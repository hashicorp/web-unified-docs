/**
 * Copyright IBM Corp. 2024, 2026
 * SPDX-License-Identifier: BUSL-1.1
 */

import { beforeEach, describe, expect, test, vi } from 'vitest'
import { vol } from 'memfs'

import {
	findContentIssues,
	hasNonYamlFrontMatter,
} from './check-content-safety.mjs'

vi.mock('node:fs')

beforeEach(() => {
	vol.reset()
})

describe('hasNonYamlFrontMatter', () => {
	test.each([
		'---\ntitle: A\n---\n',
		'---\r\ntitle: A\r\n---\r\n',
		'---yaml\ntitle: A\n---\n',
		'--- yml \ntitle: A\n---\n',
		'---  \ntitle: A\n---\n',
		'----\nnot front matter',
		'# No front matter',
		'',
	])('allows %j', (header) => {
		expect(hasNonYamlFrontMatter(header)).toBe(false)
	})

	test.each([
		'---js\n{}\n---\n',
		'--- javascript\n{}\n---\n',
		'\uFEFF---js\n{}\n---\n',
		'---coffee\n{}\n---\n',
		'---json\n{}\n---\n',
		'---yamlx\n{}\n---\n',
		'---js',
	])('flags %j', (header) => {
		expect(hasNonYamlFrontMatter(header)).toBe(true)
	})
})

describe('findContentIssues', () => {
	test('returns no issues for YAML-only content', () => {
		vol.fromJSON({
			'/content/product/v1.0.x/docs/index.mdx': '---\ntitle: A\n---\n# A',
			'/content/product/v1.0.x/img/a.png': 'png',
		})

		expect(findContentIssues('/content')).toEqual([])
	})

	test('reports files with non-YAML front matter', () => {
		vol.fromJSON({
			'/content/product/v1.0.x/docs/index.mdx': '---\ntitle: A\n---\n# A',
			'/content/product/v1.0.x/docs/evil.mdx': '---js\n{}\n---\n# B',
		})

		expect(findContentIssues('/content')).toEqual([
			'/content/product/v1.0.x/docs/evil.mdx: front matter must be YAML',
		])
	})

	test('reports symlinks to files and directories', () => {
		vol.fromJSON({
			'/content/product/v1.0.x/docs/index.mdx': '---\ntitle: A\n---\n# A',
			'/secrets/env': 'SECRET=1',
		})
		vol.mkdirSync('/content/product/v1.0.x/img', { recursive: true })
		vol.symlinkSync('/secrets/env', '/content/product/v1.0.x/img/logo.png')
		vol.symlinkSync('/secrets', '/content/product/v1.0.x/linked-dir')

		expect(findContentIssues('/content')).toEqual([
			'/content/product/v1.0.x/img/logo.png: symlinks are not allowed',
			'/content/product/v1.0.x/linked-dir: symlinks are not allowed',
		])
	})
})
