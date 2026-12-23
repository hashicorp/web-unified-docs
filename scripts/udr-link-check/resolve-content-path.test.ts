/**
 * Copyright IBM Corp. 2024, 2026
 * SPDX-License-Identifier: BUSL-1.1
 */

import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { resolveContentPath } from './resolve-content-path.mjs'

describe('resolveContentPath', () => {
	it('defaults to the whole product directory when no paths are given', () => {
		expect(resolveContentPath({ product: 'vault', specificPaths: '' })).toBe(
			'./content/vault/',
		)
		expect(
			resolveContentPath({ product: 'vault', specificPaths: '  \n ' }),
		).toBe('./content/vault/')
	})

	it('accepts one or more paths under content/', () => {
		expect(
			resolveContentPath({
				product: 'terraform',
				specificPaths:
					'content/terraform/v1.15.x/docs ./content/vault/v1.21.x/*',
			}),
		).toBe('content/terraform/v1.15.x/docs ./content/vault/v1.21.x/*')
	})

	it.each([
		['shell command substitution', 'content/a$(touch /tmp/pwned)'],
		['backticks', 'content/a`id`'],
		['command separator', 'content/a; touch /tmp/pwned'],
		['quotes', 'content/a" ; touch /tmp/pwned #'],
		['newline (output injection)', 'content/a\ncontent_path=evil'],
		['lychee option injection', '--exec /tmp/evil'],
		['absolute path', '/etc/passwd'],
		['path outside content/', 'scripts/utils'],
		['parent traversal', 'content/../.env'],
		['parent traversal in the middle', 'content/vault/../../.env'],
	])('rejects %s', (_label: string, specificPaths: string) => {
		expect(() => {
			return resolveContentPath({ product: 'vault', specificPaths })
		}).toThrow(/specific_paths/)
	})

	it.each(['', 'vault; id', '../x', 'Vault', 'a b'])(
		'rejects invalid product %j',
		(product: string) => {
			expect(() => {
				return resolveContentPath({ product, specificPaths: '' })
			}).toThrow(/product/)
		},
	)
})

describe('resolve-content-path CLI', () => {
	let tmp: string
	const script = path.resolve(__dirname, 'resolve-content-path.mjs')

	beforeEach(() => {
		tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'resolve-content-path-'))
	})

	afterEach(() => {
		fs.rmSync(tmp, { recursive: true, force: true })
	})

	const run = (env: Record<string, string>) => {
		const output = path.join(tmp, 'output')
		fs.writeFileSync(output, '')
		let status = 0
		try {
			execFileSync(process.execPath, [script], {
				env: { GITHUB_OUTPUT: output, ...env },
				stdio: 'pipe',
			})
		} catch (error) {
			status = (error as { status: number }).status
		}
		return { status, output: fs.readFileSync(output, 'utf-8') }
	}

	it('writes a single content_path output for valid input', () => {
		const result = run({ PRODUCT: 'vault', SPECIFIC_PATHS: 'content/vault/a' })

		expect(result).toEqual({
			status: 0,
			output: 'content_path=content/vault/a\n',
		})
	})

	it('fails without writing any output for malicious input', () => {
		const result = run({
			PRODUCT: 'vault',
			SPECIFIC_PATHS: 'content/a\ncontent_path=evil',
		})

		expect(result).toEqual({ status: 1, output: '' })
	})
})
