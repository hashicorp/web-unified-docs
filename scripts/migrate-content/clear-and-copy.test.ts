/**
 * Copyright IBM Corp. 2024, 2026
 * SPDX-License-Identifier: BUSL-1.1
 */

import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { clearAndCopy } from './clear-and-copy.mjs'
import { assertSafeVersionString } from './assert-safe-version-string.mjs'

describe('clearAndCopy', () => {
	let tmp: string

	beforeEach(() => {
		tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'clear-and-copy-'))
	})

	afterEach(() => {
		fs.rmSync(tmp, { recursive: true, force: true })
	})

	it('replaces the destination directory with the source directory', () => {
		const src = path.join(tmp, 'src')
		const dest = path.join(tmp, 'out', 'dest')
		fs.mkdirSync(path.join(src, 'nested'), { recursive: true })
		fs.writeFileSync(path.join(src, 'nested', 'a.mdx'), 'new')
		fs.mkdirSync(dest, { recursive: true })
		fs.writeFileSync(path.join(dest, 'stale.mdx'), 'old')

		clearAndCopy(src, dest)

		expect(fs.existsSync(path.join(dest, 'stale.mdx'))).toBe(false)
		expect(fs.readFileSync(path.join(dest, 'nested', 'a.mdx'), 'utf-8')).toBe(
			'new',
		)
	})

	it('treats shell metacharacters in paths as literal characters', () => {
		const marker = path.join(tmp, 'pwned')
		const src = path.join(tmp, 'src')
		fs.mkdirSync(src)
		fs.writeFileSync(path.join(src, 'a.mdx'), 'content')
		const dest = path.join(tmp, `v1.0.x; touch ${marker}; #`)

		clearAndCopy(src, dest)

		expect(fs.existsSync(marker)).toBe(false)
		expect(fs.readFileSync(path.join(dest, 'a.mdx'), 'utf-8')).toBe('content')
	})
})

describe('assertSafeVersionString', () => {
	it.each(['v1.15.x', 'v2.x', '2.x', 'v202410-1'])(
		'accepts %s',
		(v: string) => {
			expect(() => {
				return assertSafeVersionString(v)
			}).not.toThrow()
		},
	)

	it.each([
		'',
		'../../etc',
		'v1.0.x; touch /tmp/pwned',
		'v1.0.x$(id)',
		'v1.0.x\n',
		'v1/0.x',
		undefined,
		42,
	])('rejects %j', (v: unknown) => {
		expect(() => {
			return assertSafeVersionString(v as string)
		}).toThrow(/Unsafe version string/)
	})
})
