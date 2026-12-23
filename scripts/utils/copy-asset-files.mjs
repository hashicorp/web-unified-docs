/**
 * Copyright IBM Corp. 2024, 2026
 * SPDX-License-Identifier: BUSL-1.1
 */

import fs from 'node:fs'
import path from 'node:path'
import { batchPromises } from './batch-promises.mjs'
import { assertNotSymlink, listFiles } from './list-files.mjs'

import { PRODUCT_CONFIG } from '#productConfig.mjs'

/**
 * Check if a file is a supported asset based on its extension.
 */
export function isAssetFile(file) {
	const fileExtension = path.extname(file).toLowerCase()

	const assetExtensions = ['.png', '.jpg', '.jpeg', '.gif', '.svg', '.pdf']
	return assetExtensions.includes(fileExtension)
}

/**
 * Copy all asset files (images) from the source to the destination directory.
 */
export async function copyAssetFiles(sourceDir, destDir, changedFiles = null) {
	const filesToCheck = changedFiles
		? [...changedFiles.added, ...changedFiles.modified]
		: await listFiles(sourceDir)

	const assetFiles = filesToCheck.filter((filePath) => {
		const relativePath = path.relative(sourceDir, filePath)
		const repoSlug = relativePath.split('/')[0]
		return isAssetFile(filePath) && repoSlug in PRODUCT_CONFIG
	})

	console.log(`\nCopying Assets from ${assetFiles.length} files...`)

	await batchPromises('Assets', assetFiles, async (filePath) => {
		const relativePath = path.relative(sourceDir, filePath)
		const destPath = path.join(destDir, relativePath)
		const parentDir = path.dirname(destPath)
		if (!fs.existsSync(parentDir)) {
			fs.mkdirSync(parentDir, { recursive: true })
		}
		assertNotSymlink(filePath)
		fs.copyFileSync(filePath, destPath)
	})
}

export function copySingleAssetFile(filePath) {
	const CWD = process.cwd()
	const CONTENT_DIR = path.join(CWD, 'content')
	const ASSET_DIR_OUT = path.join(CWD, 'public', 'assets')
	console.log(`\nCopying Assets from ${filePath}...`)

	const relativePath = path.relative(CONTENT_DIR, filePath)
	const destPath = path.join(ASSET_DIR_OUT, relativePath)
	const parentDir = path.dirname(destPath)
	if (!fs.existsSync(parentDir)) {
		fs.mkdirSync(parentDir, { recursive: true })
	}
	assertNotSymlink(filePath)
	fs.copyFileSync(filePath, destPath)
}
