/**
 * Copyright IBM Corp. 2024, 2026
 * SPDX-License-Identifier: BUSL-1.1
 */

import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { remarkGetImages } from './remark-get-images-plugin'

// The action pins ESM-only versions of these packages that the root
// workspace does not install, so stand in minimal equivalents.
vi.mock('unist-util-is', () => {
	return {
		is: (node: { type: string }, type: string) => {
			return node.type === type
		},
	}
})
vi.mock('unist-util-visit', () => {
	type TreeNode = { type: string; children?: TreeNode[] }
	const walk = (
		node: TreeNode,
		test: (n: TreeNode) => boolean,
		visitor: (n: TreeNode) => void,
	): void => {
		if (test(node)) {
			visitor(node)
		}
		node.children?.forEach((child: TreeNode) => {
			return walk(child, test, visitor)
		})
	}
	return { visit: walk }
})

const treeWithImage = (url: string) => {
	return {
		type: 'root',
		children: [
			{
				type: 'paragraph',
				children: [{ type: 'image', url, alt: '', title: null }],
			},
		],
	}
}

// remarkGetImages is a unified attacher: calling it returns the transformer
const runPlugin = (sourceDir: string, imageSet: Set<string>, url: string) => {
	const attacher = remarkGetImages as unknown as (
		dir: string,
		set: Set<string>,
	) => (tree: unknown) => void
	attacher(sourceDir, imageSet)(treeWithImage(url))
}

describe('remarkGetImages', () => {
	let tmp: string
	let sourceDir: string

	beforeEach(() => {
		tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'remark-images-'))
		sourceDir = path.join(tmp, 'terraform-docs-common')
		fs.mkdirSync(path.join(sourceDir, 'img'), { recursive: true })
		fs.writeFileSync(path.join(sourceDir, 'img', 'ok.png'), 'png')
		fs.writeFileSync(path.join(tmp, 'secret.txt'), 'secret')
	})

	afterEach(() => {
		fs.rmSync(tmp, { recursive: true, force: true })
	})

	it('collects images inside the source directory', () => {
		const imageSet = new Set<string>()

		runPlugin(sourceDir, imageSet, '/img/ok.png')

		expect([...imageSet]).toEqual([path.join(sourceDir, 'img', 'ok.png')])
	})

	it('rejects image paths that traverse outside the source directory', () => {
		const imageSet = new Set<string>()

		expect(() => {
			runPlugin(sourceDir, imageSet, '/../secret.txt')
		}).toThrow(/outside/)
		expect(imageSet.size).toBe(0)
	})

	it('rejects images that are symlinks to files outside the source directory', () => {
		fs.symlinkSync(
			path.join(tmp, 'secret.txt'),
			path.join(sourceDir, 'img', 'link.png'),
		)
		const imageSet = new Set<string>()

		expect(() => {
			runPlugin(sourceDir, imageSet, '/img/link.png')
		}).toThrow(/outside/)
		expect(imageSet.size).toBe(0)
	})

	it('still reports missing images inside the source directory', () => {
		expect(() => {
			runPlugin(sourceDir, new Set<string>(), '/img/missing.png')
		}).toThrow(/image not found/)
	})
})
