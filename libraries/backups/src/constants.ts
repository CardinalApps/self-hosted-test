// The three top-level prefixes inside a backup container. Every byte a client can address lives
// under one of them, so changing a value here is a storage-layout break.

export const BLOBS_PREFIX = 'blobs'
export const MANIFESTS_PREFIX = 'manifests'
export const KEYS_PREFIX = 'keys'

export const MANIFEST_EXTENSION = '.jsonl.zst'

// Bumped only when a manifest can no longer be read by the previous reader.
export const MANIFEST_FORMAT_VERSION = 1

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
