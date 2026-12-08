import { ROOT_KEY_BYTES } from './constants'
import {
  bytesToHex,
  hexToBytes,
  toFreshBuffer,
} from './encoding'

// A content ID is the name of an immutable blob. Both modes emit 64 lowercase hex characters, so
// storage paths look identical whether or not end-to-end encryption is on.

const SHA256_HEX_LENGTH = 64
const HEX_DIGEST = /^[0-9a-f]{64}$/

// Plain backups: the blob is named by the file's own sha256.
export async function deriveContentId(sha256Hex: string): Promise<string> {
  return normalizeDigestHex(sha256Hex, 'deriveContentId')
}

// E2E backups: HMAC the plaintext digest under the backup's data root key. A raw sha256 is
// lookup-able against known-file corpora, so the server must never see one; two accounts holding
// the same file still get different blob names because their root keys differ.
export async function deriveContentIdE2E(rootKey: Uint8Array, sha256Hex: string): Promise<string> {
  if (!(rootKey instanceof Uint8Array) || rootKey.length !== ROOT_KEY_BYTES) {
    throw new RangeError(
      `deriveContentIdE2E: rootKey must be ${ROOT_KEY_BYTES} bytes (got ${rootKey?.length ?? 'non-Uint8Array'})`,
    )
  }

  const digest = hexToBytes(normalizeDigestHex(sha256Hex, 'deriveContentIdE2E'))
  const key = await crypto.subtle.importKey(
    'raw',
    toFreshBuffer(rootKey),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  return bytesToHex(new Uint8Array(await crypto.subtle.sign('HMAC', key, digest)))
}

function normalizeDigestHex(sha256Hex: string, label: string): string {
  if (typeof sha256Hex !== 'string' || sha256Hex.length !== SHA256_HEX_LENGTH) {
    throw new RangeError(`${label}: sha256Hex must be ${SHA256_HEX_LENGTH} hex characters`)
  }
  const lower = sha256Hex.toLowerCase()
  if (!HEX_DIGEST.test(lower)) {
    throw new RangeError(`${label}: sha256Hex must be ${SHA256_HEX_LENGTH} hex characters`)
  }
  return lower
}
