/**
 * Copyright IBM Corp. 2024, 2026
 * SPDX-License-Identifier: BUSL-1.1
 */

import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { assertGitHash, checkoutRef } from './checkout-ref.mjs'

const git = (cwd: string, ...args: string[]): string => {
	return execFileSync('git', args, { cwd, encoding: 'utf-8' }).trim()
}

describe('assertGitHash', () => {
	it.each([
		'0123456789abcdef0123456789abcdef01234567',
		'ABCDEF0123456789ABCDEF0123456789ABCDEF01',
		'0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
	])('accepts %s', (hash: string) => {
		expect(() => {
			return assertGitHash(hash)
		}).not.toThrow()
	})

	it.each([
		'',
		'abc123',
		'main',
		'HEAD~1',
		'--upload-pack=touch /tmp/pwned',
		'0123456789abcdef0123456789abcdef01234567; touch /tmp/pwned',
		'0123456789abcdef0123456789abcdef01234567\n',
		'$(id)0123456789abcdef0123456789abcdef01',
		undefined,
		42,
	])('rejects %j', (hash: unknown) => {
		expect(() => {
			return assertGitHash(hash as string)
		}).toThrow(/Invalid git hash/)
	})
})

describe('checkoutRef', () => {
	let tmp: string
	let repo: string
	let firstHash: string

	beforeEach(() => {
		tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'checkout-ref-'))
		repo = path.join(tmp, 'repo')
		fs.mkdirSync(repo)
		git(repo, 'init', '-q')
		git(repo, 'config', 'user.email', 'test@example.com')
		git(repo, 'config', 'user.name', 'Test')
		git(repo, 'config', 'commit.gpgsign', 'false')
		fs.writeFileSync(path.join(repo, 'file.txt'), 'one')
		git(repo, 'add', '.')
		git(repo, 'commit', '-q', '-m', 'one')
		firstHash = git(repo, 'rev-parse', 'HEAD')
		fs.writeFileSync(path.join(repo, 'file.txt'), 'two')
		git(repo, 'commit', '-q', '-am', 'two')
	})

	afterEach(() => {
		fs.rmSync(tmp, { recursive: true, force: true })
	})

	it('checks out the requested commit', () => {
		checkoutRef(repo, firstHash, { stdio: 'ignore' })

		expect(fs.readFileSync(path.join(repo, 'file.txt'), 'utf-8')).toBe('one')
	})

	it('does not run shell syntax embedded in the hash', () => {
		const marker = path.join(tmp, 'pwned')

		expect(() => {
			checkoutRef(repo, `${firstHash}; touch ${marker}`, { stdio: 'ignore' })
		}).toThrow(/Invalid git hash/)

		expect(fs.existsSync(marker)).toBe(false)
	})
})
