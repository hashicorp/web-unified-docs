/**
 * Copyright IBM Corp. 2024, 2026
 * SPDX-License-Identifier: MPL-2.0
 */

import fs from 'fs'
import path from 'node:path'

import remark from 'remark'
import flatMap from 'unist-util-flatmap'
import { PRODUCT_CONFIG } from '#productConfig.mjs'

/**
 * Magic configurable string tokens used to rewrite include paths to partials dirs.
 *
 * `@include`ing a path beginning with one of these will cause the loader to
 * attempt to resolve the path using the corresponding partials directory.
 *
 * @example `@include "{{global}}/my-partial.mdx"` will cause the loader to try
 * to attempt to resolve the path using the top-level global partials directory.
 */
export const PARTIALS_ALIAS = {
	GLOBAL: '@global',
}

function realpathOrResolve(dirPath) {
	try {
		return fs.realpathSync(dirPath)
	} catch {
		return path.resolve(dirPath)
	}
}

function isInsideAnyRoot(filePath, roots) {
	return roots.some((root) => {
		return filePath.startsWith(root + path.sep)
	})
}

/**
 * A remark plugin that allows including "partials" into other files.
 *
 * Partials are expected to be located in the provided `partialsDir`.
 *
 * Include statements must match the regex /^@include\s['"](.*)['"]$/.
 * More specifically:
 * - The path must be relative to the `partialsDir`.
 * - The path must be wrapped in single or double quotes.
 * - The path must include the file extension.
 * - There must be no other content or whitespace around the `@include`.
 * Example: `@include 'path/to/file.mdx'` or `@include "path/to/file.mdx"`
 *
 * You can also use the `{{global}}` alias to explicitly target the
 * top-level partials directory (`content/global/partials`).
 * Example: `@include "{{global}}/my-partial.mdx"`
 */
export function remarkIncludePartialsPlugin({
	partialsDir,
	targetDir,
	filePath,
}) {
	// If the partialsDir has not been provided, throw an error.
	if (!partialsDir) {
		throw new Error(
			'Error in remarkIncludePartials: The partialsDir argument is required. Please provide the path to the partials directory.',
		)
	}

	// Define the top-level partials directory
	const topLevelPartialsDir = path.resolve(
		process.cwd(),
		'content',
		'global',
		'partials',
	)
	// Included files must stay within the content directory (or, when no
	// targetDir is provided, the partials directory), even after following symlinks.
	const allowedRoots = [
		...new Set([
			path.resolve(targetDir ?? partialsDir),
			path.resolve(process.cwd(), 'content'),
		]),
	]
	const allowedRealRoots = allowedRoots.map(realpathOrResolve)
	// Set up and return the transformer function to be used as a remark plugin
	return function transformer(tree) {
		/**
		 * Note: We use flapMap, as we expect to replace single MDX paragraph nodes
		 * with detected `@include` statements with the contents of the included
		 * file, which will yield an MDX AST with multiple nodes.
		 */
		return flatMap(tree, (node) => {
			// We only allow `@include` statements in paragraph nodes, so skip others
			if (node.type !== 'paragraph') {
				return [node]
			}
			/**
			 * Detect an `@include` statement in the paragraph using a regex.
			 * Include statements follow a strict format.
			 */
			const includeRegex = /^@include\s['"](.*)['"]$/
			const includeMatch = node.children[0].value?.match(includeRegex)
			// If we do not detect an `@include` statement, return the node unchanged
			if (!includeMatch) {
				return [node]
			}
			/**
			 * Attempt to read the file contents.
			 * If successful, we continue. If we fail, we throw an error, which
			 * should block our build from proceeding.
			 */

			const [, rawPath] = includeMatch
			const globalPrefix = PARTIALS_ALIAS.GLOBAL + '/'
			const isGlobalAlias = rawPath.startsWith(globalPrefix)
			const resolvedPath = isGlobalAlias
				? rawPath.slice(globalPrefix.length)
				: rawPath
			let includePath, includeContents

			const isInternalProductAlias = rawPath.startsWith('@') && !isGlobalAlias

			if (isGlobalAlias) {
				// {{global}} paths resolve only against topLevelPartialsDir — no local fallback,
				// to prevent name conflicts with product-specific partials.
				includePath = path.join(topLevelPartialsDir, resolvedPath)
			} else {
				includePath = path.join(partialsDir, resolvedPath)
			}

			// Process internal product alias paths, which start with '@' but are not the global alias.
			// These resolve based on the repo slug of the file including the partial, and the version being built.
			if (isInternalProductAlias) {
				const relativePath = path.relative(targetDir, filePath)
				const [repoSlug, version] = relativePath.split('/')
				const verifiedVersion = PRODUCT_CONFIG[repoSlug].versionedDocs
					? version
					: ''
				const configFilePath = path.join(
					targetDir,
					repoSlug,
					verifiedVersion,
					'data',
					'version-config.json',
				)
				const [alias, ...rest] = rawPath.split('/')
				if (fs.existsSync(configFilePath)) {
					const fileData = JSON.parse(fs.readFileSync(configFilePath, 'utf8'))
					const imports = fileData.imports || []
					const matchingImport = imports.find((importEntry) => {
						return importEntry.slug === alias.slice(1) // remove the '@' from the alias to match against the slug
					})
					if (matchingImport) {
						includePath = path.join(
							targetDir,
							matchingImport['content-root'],
							matchingImport.version,
							PRODUCT_CONFIG[matchingImport.slug].contentDir,
							'partials',
							...rest,
						)
					}
				}
			}

			const outsideContentError = new Error(
				`@include path is outside the content directory. In "${filePath}", on line ${node.position.start.line}, column ${node.position.start.column}, the referenced file "${rawPath}" must resolve inside ${allowedRoots.join(' or ')}.`,
			)
			if (!isInsideAnyRoot(path.resolve(includePath), allowedRoots)) {
				throw outsideContentError
			}

			let realIncludePath
			try {
				realIncludePath = fs.realpathSync(includePath)
			} catch {
				throw new Error(
					`@include file not found. In "${filePath}", on line ${node.position.start.line}, column ${node.position.start.column}, please ensure the referenced file "${includePath}" exists.`,
				)
			}
			if (!isInsideAnyRoot(realIncludePath, allowedRealRoots)) {
				throw outsideContentError
			}

			try {
				includeContents = fs.readFileSync(includePath, 'utf8')
			} catch {
				throw new Error(
					`@include file not found. In "${filePath}", on line ${node.position.start.line}, column ${node.position.start.column}, please ensure the referenced file "${includePath}" exists.`,
				)
			}

			/**
			 * Replace the `@include` with the contents of the file.
			 * We run some processing on the file contents based on the file type.
			 *
			 * If the file is Markdown or MDX, we process it with remark to enable
			 * recursive includes, and then return the processed contents.
			 *
			 * Else for other file types, we wrap the file contents in a code block.
			 */
			const isMarkdownOrMdx = includePath.match(/\.md(?:x)?$/)
			if (isMarkdownOrMdx) {
				const processor = remark()
				processor.use(remarkIncludePartialsPlugin, {
					partialsDir,
					targetDir,
					filePath,
				})
				const ast = processor.parse(includeContents)
				return processor.runSync(ast, includeContents).children
			} else {
				const includeLang = path.extname(includePath).slice(1)
				// Return the file contents wrapped inside a "code" node and trim any leading or trailing whitespace in the file
				return [
					{
						type: 'code',
						lang: includeLang,
						value: includeContents.trim(),
					},
				]
			}
		})
	}
}
