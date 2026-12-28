/**
 * Copyright IBM Corp. 2024, 2026
 * SPDX-License-Identifier: BUSL-1.1
 */

import { execFileSync } from 'node:child_process'

/** A full git object ID: 40 hex characters (SHA-1) or 64 (SHA-256). */
const GIT_HASH_REGEX = /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/i

/**
 * Hashes come from the content API response, so they must be validated before
 * they are passed to git.
 *
 * @param {string} hash
 * @returns {void}
 * @throws {Error} If the value is not a full git object ID.
 */
export function assertGitHash(hash) {
	if (typeof hash !== 'string' || !GIT_HASH_REGEX.test(hash)) {
		throw new Error(
			`Invalid git hash from content API: ${JSON.stringify(hash)}`,
		)
	}
}

/**
 * Check out the given commit hash in a cloned repository. The hash is
 * validated, and git is run without a shell, so the value is never
 * interpreted as shell syntax.
 *
 * @param {string} cloneDir Path to the cloned repository.
 * @param {string} hash Full commit hash to check out.
 * @param {import('node:child_process').ExecFileSyncOptions} [options]
 * @returns {void}
 */
export function checkoutRef(cloneDir, hash, options = {}) {
	assertGitHash(hash)
	execFileSync('git', ['-c', 'advice.detachedHead=false', 'checkout', hash], {
		stdio: 'inherit',
		...options,
		cwd: cloneDir,
	})
}
