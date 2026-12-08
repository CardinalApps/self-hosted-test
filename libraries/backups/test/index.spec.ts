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
      'CHUNK_SIZE',
      'FILE_CIPHER_FORMAT_VERSION',
      'WRAPPED_KEY_FORMAT_VERSION',
      'RECOVERY_KIT_FORMAT_VERSION',
      'FILE_KEY_INFO',
      'ROOT_KEY_BYTES',
      'ARGON2ID_SALT_BYTES',
      'DEFAULT_ARGON2ID_PARAMS',

      // Errors
      'BackupsError',
      'ManifestFormatError',
      'ManifestTruncatedError',
      'KeyUnwrapError',
      'ChunkAuthenticationError',
      'CiphertextTruncatedError',
      'RecoveryKitFormatError',

      // Content IDs
      'deriveContentId',
      'deriveContentIdE2E',

      // Manifests
      'writeManifest',
      'openManifest',

      // Crypto
      'deriveKek',
      'generateArgon2idSalt',
      'defaultArgon2idParams',
      'generateRootKey',
      'wrapRootKey',
      'unwrapRootKey',
      'deriveFileKey',
      'encryptFile',
      'decryptFile',
      'ciphertextLength',
      'createRecoveryKit',
      'parseRecoveryKit',
    ]

    for (const name of expected) {
      expect((Backups as Record<string, unknown>)[name]).toBeDefined()
    }
  })
})
