/**
 * Copyright IBM Corp. 2024, 2026
 * SPDX-License-Identifier: BUSL-1.1
 */

/**
 * Fails if anything under `content/` is a symlink, or if any file uses
 * non-YAML front matter (for example `---js`). The build refuses both.
 *
 * Usage: node scripts/check-content-safety.mjs [contentDir]
 */

import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

// `---` followed by anything other than `-` or whitespace on the first line,
// except an explicit yaml/yml language.
const NON_YAML_FRONT_MATTER_REGEX =
	/^\uFEFF?---(?!-)[ \t]*(?!(?:ya?ml)?[ \t]*\r?\n)\S/i
const HEADER_BYTES = 256

function readFileHeader(filePath) {
	const fd = fs.openSync(filePath, 'r')
	try {
		const buffer = Buffer.alloc(HEADER_BYTES)
		const bytesRead = fs.readSync(fd, buffer, 0, HEADER_BYTES, 0)
		return buffer.toString('utf8', 0, bytesRead)
	} finally {
		fs.closeSync(fd)
	}
}

export function hasNonYamlFrontMatter(fileHeader) {
	return NON_YAML_FRONT_MATTER_REGEX.test(fileHeader)
}

/**
 * @param {string} contentDir
 * @returns {string[]} human-readable problems, empty if none
 */
export function findContentIssues(contentDir) {
	const issues = []
	const pending = [contentDir]

	while (pending.length > 0) {
		const dir = pending.pop()
		for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
			const entryPath = path.join(dir, entry.name)
			if (entry.isSymbolicLink()) {
				issues.push(`${entryPath}: symlinks are not allowed`)
			} else if (entry.isDirectory()) {
				pending.push(entryPath)
			} else if (
				entry.isFile() &&
				hasNonYamlFrontMatter(readFileHeader(entryPath))
			) {
				issues.push(`${entryPath}: front matter must be YAML`)
			}
		}
	}

	return issues.sort()
}

function isRunFromCommandLine() {
	if (!process.argv[1]) {
		return false
	}

	return import.meta.url === pathToFileURL(process.argv[1]).href
}

if (isRunFromCommandLine()) {
	const contentDir = path.resolve(process.argv[2] ?? 'content')
	const issues = findContentIssues(contentDir)
	if (issues.length > 0) {
		console.error(`Found ${issues.length} content issue(s):`)
		for (const issue of issues) {
			console.error(`  ${issue}`)
		}
		process.exit(1)
	}
	console.log(`No content issues found in ${contentDir}`)
}
