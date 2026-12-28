/**
 * Copyright IBM Corp. 2024, 2026
 * SPDX-License-Identifier: BUSL-1.1
 */

import fs from 'node:fs'
import path from 'node:path'
import { promisify } from 'node:util'

const readdir = promisify(fs.readdir)
const lstat = promisify(fs.lstat)

function symlinkError(filePath) {
	return new Error(
		`Symlinks are not allowed in content directories: "${filePath}"`,
	)
}

/**
 * Throws if the given path is a symlink, so content can't pull in files from
 * outside the repository. Missing paths are ignored.
 *
 * @param {string} filePath
 */
export function assertNotSymlink(filePath) {
	if (fs.lstatSync(filePath, { throwIfNoEntry: false })?.isSymbolicLink()) {
		throw symlinkError(filePath)
	}
}

/**
 * Given the path to a directory,
 *
 * Return a list of all files in the directory, walking the directory
 * recursively, in parallel, to surface all files within subdirectories.
 * Throws if a symlink is found.
 *
 * @param {string} dir
 * @returns {Promise<string[]>} a list of all files in the directory
 */
export async function listFiles(dir) {
	// Gather all entries in the directory, which may be files or nested dirs
	const entries = await readdir(dir)
	// Map over each entry, keep files as-is, and recursively walk directories
	const files = await Promise.all(
		entries.map(async (entry) => {
			const fullPath = path.resolve(dir, entry)
			const stats = await lstat(fullPath)
			if (stats.isSymbolicLink()) {
				throw symlinkError(fullPath)
			}
			const isDirectory = stats.isDirectory()
			return isDirectory ? listFiles(fullPath) : fullPath
		}),
	)
	// Flatten the array, exploding lists of files yielded from directories
	return files.flat()
}
