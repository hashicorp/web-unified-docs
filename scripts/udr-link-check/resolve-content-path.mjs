/**
 * Copyright IBM Corp. 2024, 2026
 * SPDX-License-Identifier: BUSL-1.1
 */

import fs from 'node:fs'
import { pathToFileURL } from 'node:url'

const PRODUCT_REGEX = /^[a-z0-9][a-z0-9-]*$/
// Each path must live under content/. Glob characters are allowed because
// lychee expands them; nothing here can start an option or a shell construct.
const CONTENT_PATH_REGEX = /^(?:\.\/)?content\/[A-Za-z0-9._/*@-]*$/

/**
 * Build the lychee input path(s) for the UDR link check from the workflow
 * dispatch inputs. Both inputs are untrusted strings, so they are validated
 * rather than escaped, and the result is safe to pass through later steps.
 *
 * @param {object} args
 * @param {string} args.product Product directory name under `content/`.
 * @param {string} [args.specificPaths] Optional whitespace-separated paths
 * under `content/`.
 * @returns {string} A space-separated list of validated paths.
 * @throws {Error} If an input is invalid.
 */
export function resolveContentPath({ product, specificPaths = '' }) {
	if (typeof product !== 'string' || !PRODUCT_REGEX.test(product)) {
		throw new Error('Invalid product input.')
	}

	const paths = specificPaths.split(/\s+/).filter(Boolean)
	if (paths.length === 0) {
		return `./content/${product}/`
	}

	for (const candidate of paths) {
		if (
			!CONTENT_PATH_REGEX.test(candidate) ||
			candidate.split('/').includes('..')
		) {
			throw new Error(
				'Invalid specific_paths input: each path must be under content/ and contain only letters, numbers, and . _ / * @ - characters, with no ".." segments.',
			)
		}
	}
	return paths.join(' ')
}

// Run as a CLI from the workflow: inputs arrive via environment variables so
// they are never interpolated into shell script text.
if (
	process.argv[1] &&
	import.meta.url === pathToFileURL(process.argv[1]).href
) {
	try {
		const contentPath = resolveContentPath({
			product: process.env.PRODUCT,
			specificPaths: process.env.SPECIFIC_PATHS ?? '',
		})
		fs.appendFileSync(
			process.env.GITHUB_OUTPUT,
			`content_path=${contentPath}\n`,
		)
	} catch (error) {
		console.error(`::error::${error.message}`)
		process.exit(1)
	}
}
