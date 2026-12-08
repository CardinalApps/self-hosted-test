import type { Argon2idCost } from './types'

// The three top-level prefixes inside a backup container. Every byte a client can address lives
// under one of them, so changing a value here is a storage-layout break.

export const BLOBS_PREFIX = 'blobs'
export const MANIFESTS_PREFIX = 'manifests'
export const KEYS_PREFIX = 'keys'

export const MANIFEST_EXTENSION = '.jsonl.zst'

// Bumped only when a manifest can no longer be read by the previous reader.
export const MANIFEST_FORMAT_VERSION = 1

// --- End-to-end encryption -------------------------------------------------------------------
// The values below are a wire format. Once a real backup exists they can be extended behind a new
// version number, never redefined: every one of them is baked into ciphertext that must still
// decrypt years from now.

// Plaintext bytes sealed into one AES-256-GCM chunk.
export const CHUNK_SIZE = 8 * 1024 * 1024

// Travels in each chunk's additional authenticated data, so a bump invalidates old ciphertext by
// construction rather than by a header check.
export const FILE_CIPHER_FORMAT_VERSION = 1

// Versions of the two JSON documents this library defines: the wrapped root key stored at
// `keys/<backupId>` and the recovery kit the user downloads at setup.
export const WRAPPED_KEY_FORMAT_VERSION = 1
export const RECOVERY_KIT_FORMAT_VERSION = 1

// HKDF context string. Any future derivation off the root key must pick a different one so the two
// can never produce the same key.
export const FILE_KEY_INFO = 'cardinal-backups-file-v1'

export const ROOT_KEY_BYTES = 32
export const KEK_BYTES = 32
export const FILE_KEY_BYTES = 32
export const SHA256_BYTES = 32
export const ARGON2ID_SALT_BYTES = 16
export const GCM_NONCE_BYTES = 12
export const GCM_TAG_BYTES = 16

// Argon2id cost for new backups, stored per blob so it can be raised later without breaking old
// ones. 64 MiB / t=3 is RFC 9106's second recommended configuration and comfortably above every
// OWASP Argon2id minimum; parallelism stays at 1 because the WASM build runs lanes serially, and a
// lane count the verifier can't parallelize buys nothing.
export const DEFAULT_ARGON2ID_PARAMS: Argon2idCost = {
  memoryKiB: 65536,
  iterations: 3,
  parallelism: 1,
}

// Content-addressed blob holding one source file's bytes (encrypted or plain).
export function blobPath(contentId: string): string {
  return `${BLOBS_PREFIX}/${assertPathSegment(contentId, 'contentId')}`
}

// One snapshot. `ts` is the snapshot's creation time and doubles as its identifier.
export function manifestPath(backupId: string, ts: Date | string): string {
  return `${MANIFESTS_PREFIX}/${assertPathSegment(backupId, 'backupId')}/${toIsoTimestamp(ts)}${MANIFEST_EXTENSION}`
}

// The wrapped end-to-end key material for a backup.
export function keyPath(backupId: string): string {
  return `${KEYS_PREFIX}/${assertPathSegment(backupId, 'backupId')}`
}

// Path builders take identifiers that originate in manifests and databases, so they refuse anything
// that could address a blob outside the prefix it was asked for.
function assertPathSegment(value: string, label: string): string {
  if (typeof value !== 'string' || value.length === 0) {
    throw new RangeError(`${label} must be a non-empty string`)
  }
  if (value.includes('/') || value.includes('\\') || value.includes('..')) {
    throw new RangeError(
      `${label} must not contain path separators or traversal sequences (got ${JSON.stringify(value)})`,
    )
  }
  return value
}

function toIsoTimestamp(ts: Date | string): string {
  if (ts instanceof Date) {
    if (Number.isNaN(ts.getTime())) throw new RangeError('ts must be a valid Date')
    return ts.toISOString()
  }
  if (typeof ts !== 'string' || Number.isNaN(Date.parse(ts))) {
    throw new RangeError(`ts must be a Date or an ISO 8601 string (got ${JSON.stringify(ts)})`)
  }
  return ts
}
