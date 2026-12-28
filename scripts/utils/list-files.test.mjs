/**
 * Copyright IBM Corp. 2024, 2026
 * SPDX-License-Identifier: BUSL-1.1
 */

import { beforeEach, describe, expect, test, vi } from 'vitest'
import { vol } from 'memfs'

import { assertNotSymlink, listFiles } from './list-files.mjs'

vi.mock('node:fs')

beforeEach(() => {
	vol.reset()
	vol.fromJSON({
		'/content/product/docs/index.mdx': '# Index',
		'/content/product/img/logo.png': 'png',
		'/outside/secret.txt': 'secret',
	})
})

describe('listFiles', () => {
	test('lists files recursively', async () => {
		expect((await listFiles('/content')).sort()).toEqual([
			'/content/product/docs/index.mdx',
			'/content/product/img/logo.png',
		])
	})

	test('throws on a symlinked file', async () => {
		vol.symlinkSync('/outside/secret.txt', '/content/product/img/secret.png')

		await expect(listFiles('/content')).rejects.toThrow(
			'Symlinks are not allowed',
		)
	})

	test('throws on a symlinked directory', async () => {
		vol.symlinkSync('/outside', '/content/product/linked')

		await expect(listFiles('/content')).rejects.toThrow(
			'Symlinks are not allowed',
		)
	})
})

describe('assertNotSymlink', () => {
	test('allows regular and missing files', () => {
		expect(() => {
			return assertNotSymlink('/content/product/img/logo.png')
		}).not.toThrow()
		expect(() => {
			return assertNotSymlink('/content/missing.png')
		}).not.toThrow()
	})

	test('throws on a symlink', () => {
		vol.symlinkSync('/outside/secret.txt', '/content/product/img/secret.png')

		expect(() => {
			return assertNotSymlink('/content/product/img/secret.png')
		}).toThrow('Symlinks are not allowed')
	})
})
