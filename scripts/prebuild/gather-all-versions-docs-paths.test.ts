/**
 * Copyright IBM Corp. 2024, 2026
 * SPDX-License-Identifier: BUSL-1.1
 */

import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { expect, test, vi, afterEach, beforeEach, describe } from 'vitest'
import {
	gatherAllVersionsDocsPaths,
	getProductPaths,
} from './gather-all-versions-docs-paths.mjs'
import * as repoConfig from '#productConfig.mjs'

afterEach(() => {
	vi.restoreAllMocks()
})

// gatherAllVersionsDocsPaths tests

test('gatherAllDocsPaths returns the paths', async () => {
	vi.spyOn(repoConfig, 'PRODUCT_CONFIG', 'get').mockReturnValue({
		'terraform-plugin-framework': {
			assetDir: 'img',
			basePaths: ['plugin/framework'],
			contentDir: 'docs',
			dataDir: 'data',
			productSlug: 'terraform',
			semverCoerce: () => {},
			versionedDocs: true,
			websiteDir: 'website',
		},
	})
	const versionMetadata = {
		'terraform-plugin-framework': [
			{ version: 'v1.13.x', releaseStage: 'stable', isLatest: true },
			{ version: 'v1.12.x', releaseStage: 'stable', isLatest: false },
		],
	}
	const result = await gatherAllVersionsDocsPaths(versionMetadata)

	expect(result['terraform-plugin-framework']).toEqual(
		expect.objectContaining({
			'v1.13.x': expect.arrayContaining([
				expect.objectContaining({
					path: 'terraform/plugin/framework/acctests',
				}),
			]),
		}),
	)
})

test('gatherAllDocsPaths throws an error if no version metadata is found for a product', async () => {
	vi.spyOn(repoConfig, 'PRODUCT_CONFIG', 'get').mockReturnValue({
		test: {
			assetDir: 'public',
			contentDir: 'content',
			dataDir: 'data',
			productSlug: 'test',
			semverCoerce: () => {},
			versionedDocs: true,
			websiteDir: 'website',
		},
	})
	const versionMetadata = {}
	await expect(gatherAllVersionsDocsPaths(versionMetadata)).rejects.toThrow(
		'No version metadata found for product',
	)
})

// getProductPaths tests

describe('getProductPaths with real file metadata', () => {
	let originalCwd: string
	let tmp: string

	const git = (...args: string[]): string => {
		return execFileSync('git', args, { cwd: tmp, encoding: 'utf-8' }).trim()
	}

	beforeEach(() => {
		originalCwd = process.cwd()
		tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gather-paths-'))
		git('init', '-q')
		git('config', 'user.email', 'test@example.com')
		git('config', 'user.name', 'Test')
		git('config', 'commit.gpgsign', 'false')
		process.chdir(tmp)
	})

	afterEach(() => {
		process.chdir(originalCwd)
		fs.rmSync(tmp, { recursive: true, force: true })
	})

	test('reads created_at from git history', async () => {
		fs.mkdirSync(path.join(tmp, 'docs'))
		fs.writeFileSync(path.join(tmp, 'docs', 'page.mdx'), '# Page\n')
		git('add', '.')
		git('commit', '-q', '-m', 'add page')

		const result = await getProductPaths('docs', 'terraform', true)

		expect(result).toHaveLength(1)
		expect(result[0].created_at).toBe(
			git('log', '--format=%cI', '--max-count=1'),
		)
	})

	test('does not execute shell syntax in content file names', async () => {
		const fileName = 'x$(touch pwned-marker)`touch pwned-backtick`.mdx'
		fs.mkdirSync(path.join(tmp, 'docs'))
		fs.writeFileSync(path.join(tmp, 'docs', fileName), '# Page\n')
		git('add', '.')
		git('commit', '-q', '-m', 'add page')

		const result = await getProductPaths('docs', 'terraform', true)

		expect(fs.existsSync(path.join(tmp, 'pwned-marker'))).toBe(false)
		expect(fs.existsSync(path.join(tmp, 'pwned-backtick'))).toBe(false)
		expect(result[0].created_at).toBe(
			git('log', '--format=%cI', '--max-count=1'),
		)
	})
})
