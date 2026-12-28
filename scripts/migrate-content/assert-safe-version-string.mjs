/**
 * Copyright IBM Corp. 2024, 2026
 * SPDX-License-Identifier: BUSL-1.1
 */

import { isVersionPathSegment } from '../utils/version-regex.mjs'

/**
 * Version strings from the content API are used to build output directory
 * paths, so they must be a single, recognized version path segment.
 *
 * @param {string} versionString
 * @returns {void}
 * @throws {Error} If the value is not a recognized version path segment.
 */
export function assertSafeVersionString(versionString) {
	if (
		typeof versionString !== 'string' ||
		!isVersionPathSegment(versionString)
	) {
		throw new Error(
			`Unsafe version string from content API: ${JSON.stringify(versionString)}`,
		)
	}
}
