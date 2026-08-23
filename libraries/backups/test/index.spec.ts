import {
  test,
  expect,
  describe,
} from '@jest/globals'

import * as Backups from '../src'

// Surface check: barrel must export everything callers depend on.
describe('@cardinalapps/backups barrel exports', () => {
  test('exposes every required named export and none is undefined', () => {
    const expected = [
      // Constants
      'MANIFEST_EXTENSION',
      'MANIFEST_FORMAT_VERSION',
      'BLOBS_PREFIX',
      'MANIFESTS_PREFIX',
      'KEYS_PREFIX',
      'blobPath',
      'manifestPath',
      'keyPath',

      // Errors
      'BackupsError',
      'ManifestFormatError',
      'ManifestTruncatedError',

      // Content IDs
      'deriveContentId',
      'deriveContentIdE2E',

      // Manifests
      'writeManifest',
      'openManifest',
    ]

    for (const name of expected) {
      expect((Backups as Record<string, unknown>)[name]).toBeDefined()
    }
  })
})
