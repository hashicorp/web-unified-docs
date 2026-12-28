/**
 * Copyright IBM Corp. 2024, 2026
 * SPDX-License-Identifier: BUSL-1.1
 */

import { afterEach, describe, expect, test } from 'vitest'
import grayMatter from 'gray-matter'

import { parseFrontMatter, stringifyFrontMatter } from './front-matter.mjs'

const SIDE_EFFECT_KEY = '__frontMatterSideEffect'

afterEach(() => {
	delete globalThis[SIDE_EFFECT_KEY]
})

describe('parseFrontMatter', () => {
	test('parses YAML front matter the same way as gray-matter defaults', () => {
		const input = `---
page_title: Example
description: |-
  Multi-line
  description
tags:
  - one
  - two
---

# Hello
`
		const expected = grayMatter(input)
		const result = parseFrontMatter(input)

		expect(result.data).toEqual(expected.data)
		expect(result.content).toBe(expected.content)
		expect(result.matter).toBe(expected.matter)
	})

	test('accepts an explicit yaml or yml language', () => {
		expect(parseFrontMatter('---yaml\ntitle: A\n---\nbody').data).toEqual({
			title: 'A',
		})
		expect(parseFrontMatter('---yml\ntitle: B\n---\nbody').data).toEqual({
			title: 'B',
		})
	})

	test('handles input without front matter', () => {
		expect(parseFrontMatter('# Just content').data).toEqual({})
		expect(parseFrontMatter('').data).toEqual({})
	})

	test.each(['js', 'javascript', 'JS', 'coffee', 'cson', 'json', 'toml'])(
		'rejects `---%s` front matter',
		(language) => {
			expect(() => {
				return parseFrontMatter(`---${language}\n{ title: 'x' }\n---\nbody`)
			}).toThrow(/only YAML front matter is supported/)
		},
	)

	test('does not execute JavaScript front matter', () => {
		const input = `---js
{ title: (globalThis.${SIDE_EFFECT_KEY} = true, 'pwned') }
---
body`

		expect(() => {
			return parseFrontMatter(input)
		}).toThrow()
		expect(globalThis[SIDE_EFFECT_KEY]).toBeUndefined()
	})

	test('does not execute JavaScript front matter preceded by a BOM', () => {
		const input = `\uFEFF---javascript
globalThis.${SIDE_EFFECT_KEY} = true
---
body`

		expect(() => {
			return parseFrontMatter(input)
		}).toThrow()
		expect(globalThis[SIDE_EFFECT_KEY]).toBeUndefined()
	})
})

describe('stringifyFrontMatter', () => {
	test('matches gray-matter stringify output for YAML', () => {
		const data = { page_title: 'Example', tags: ['a', 'b'] }
		expect(stringifyFrontMatter('# Body\n', data)).toBe(
			grayMatter.stringify('# Body\n', data),
		)
	})

	test('does not execute JavaScript front matter in content', () => {
		const content = `---js
{ title: (globalThis.${SIDE_EFFECT_KEY} = true, 'pwned') }
---
body`

		expect(() => {
			return stringifyFrontMatter(content, { title: 'Safe' })
		}).toThrow(/only YAML front matter is supported/)
		expect(globalThis[SIDE_EFFECT_KEY]).toBeUndefined()
	})
})
