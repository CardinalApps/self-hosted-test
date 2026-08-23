import {
  FILE_KEY_BYTES,
  FILE_KEY_INFO,
  ROOT_KEY_BYTES,
  SHA256_BYTES,
} from '../constants'
import { assertByteLength, toFreshBuffer } from '../encoding'

// Salting HKDF with the plaintext's own digest is what makes encryption deterministic inside one
// backup — identical files encrypt to identical bytes, so deduplication survives encryption — while
// staying useless across accounts, whose root keys differ.
export async function deriveFileKey(rootKey: Uint8Array, plaintextSha256: Uint8Array): Promise<Uint8Array> {
  assertByteLength(rootKey, ROOT_KEY_BYTES, 'deriveFileKey: rootKey')
  assertByteLength(plaintextSha256, SHA256_BYTES, 'deriveFileKey: plaintextSha256')

  const ikm = await crypto.subtle.importKey('raw', toFreshBuffer(rootKey), 'HKDF', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'HKDF',
      hash: 'SHA-256',
      salt: toFreshBuffer(plaintextSha256),
      info: new TextEncoder().encode(FILE_KEY_INFO),
    },
    ikm,
    FILE_KEY_BYTES * 8,
  )

  return new Uint8Array(bits)
}
