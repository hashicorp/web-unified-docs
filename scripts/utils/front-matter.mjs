/**
 * Copyright IBM Corp. 2024, 2026
 * SPDX-License-Identifier: BUSL-1.1
 */

import fs from 'node:fs'

import grayMatter from 'gray-matter'

const ALLOWED_LANGUAGES = new Set(['yaml', 'yml'])

function rejectEngine(language) {
	const reject = () => {
		throw new Error(
			`Front matter language "${language}" is not allowed; only YAML front matter is supported`,
		)
	}
	return { parse: reject, stringify: reject }
}

/**
 * gray-matter merges custom engines with its defaults (which include an
 * `eval`-based JavaScript engine), so non-YAML engines must be overridden
 * rather than omitted. The default YAML engine is left untouched.
 */
export const YAML_ONLY_OPTIONS = Object.freeze({
	language: 'yaml',
	engines: Object.freeze({
		javascript: rejectEngine('javascript'),
		js: rejectEngine('js'),
		coffee: rejectEngine('coffee'),
		coffeescript: rejectEngine('coffeescript'),
		cson: rejectEngine('cson'),
		json: rejectEngine('json'),
	}),
})

function assertYamlLanguage(input) {
	const str = String(input ?? '').replace(/^\uFEFF/, '')
	// Mirrors gray-matter: `----` is not an opening delimiter.
	if (!str.startsWith('---') || str.charAt(3) === '-') {
		return
	}
	const language = grayMatter.language(str).name.toLowerCase()
	if (language && !ALLOWED_LANGUAGES.has(language)) {
		throw new Error(
			`Front matter language "${language}" is not allowed; only YAML front matter is supported`,
		)
	}
}

/**
 * Parses YAML front matter with gray-matter. Throws if the front matter
 * declares any other language (for example `---js`).
 *
 * @param {string} input
 */
export function parseFrontMatter(input) {
	assertYamlLanguage(input)
	const file = grayMatter(input, YAML_ONLY_OPTIONS)
	if (file.language && !ALLOWED_LANGUAGES.has(file.language.toLowerCase())) {
		throw new Error(
			`Front matter language "${file.language}" is not allowed; only YAML front matter is supported`,
		)
	}
	return file
}

/**
 * Reads a file and parses its YAML-only front matter.
 *
 * @param {string} filePath
 */
export function readFrontMatter(filePath) {
	const file = parseFrontMatter(fs.readFileSync(filePath, 'utf8'))
	file.path = filePath
	return file
}

/**
 * Same as `grayMatter.stringify`, but any front matter found in `content`
 * is parsed with the YAML-only options.
 *
 * @param {string} content
 * @param {object} data
 */
export function stringifyFrontMatter(content, data) {
	return grayMatter.stringify(parseFrontMatter(content), data)
}
