import { createHash, hkdfSync } from 'node:crypto'

import {
  test,
  expect,
  describe,
} from '@jest/globals'

import { FILE_KEY_INFO, deriveFileKey } from '../../src'

// Vectors produced once with node:crypto (OpenSSL HKDF), which is a different implementation from
// the WebCrypto `deriveBits` path under test:
//   plaintext        = utf8('cardinal secure backups wire format v1')
//   PLAINTEXT_SHA256 = sha256(plaintext)
//   FILE_KEY         = hkdfSync('sha256', ROOT_KEY, PLAINTEXT_SHA256, utf8(FILE_KEY_INFO), 32)
const ROOT_KEY = Uint8Array.from({ length: 32 }, (_unused, i) => i)
const PLAINTEXT_SHA256 = hexToBytes('995880621ada4a64302cc705f92062f0a55a41e7e120120af3c9ff0f9f1b4258')
const FILE_KEY = '0fc98c3251ba78fed110a7d0b716550fa5a33be8720bb1c3d40271d02a5f8479'

function hexToBytes(hex: string): Uint8Array {
  const out = new Uint8Array(hex.length / 2)
  for (let i = 0; i < out.length; i++) out[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16)
  return out
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

describe('FILE_KEY_INFO', () => {
  // The info string domain-separates file keys from any future derivation off the same root key.
  test('is the pinned context string', () => {
    expect(FILE_KEY_INFO).toBe('cardinal-backups-file-v1')
  })
})

describe('deriveFileKey', () => {
  test('matches the pinned HKDF-SHA256 vector', async () => {
    const key = await deriveFileKey(ROOT_KEY, PLAINTEXT_SHA256)
    expect(toHex(key)).toBe(FILE_KEY)
  })

  test('agrees with an independent HKDF implementation for random inputs', async () => {
    for (let i = 0; i < 5; i++) {
      const rootKey = crypto.getRandomValues(new Uint8Array(32))
      const digest = new Uint8Array(createHash('sha256').update(`sample-${i}`).digest())
      const expected = new Uint8Array(
        hkdfSync('sha256', rootKey, digest, new TextEncoder().encode(FILE_KEY_INFO), 32),
      )
      await expect(deriveFileKey(rootKey, digest).then(toHex)).resolves.toBe(toHex(expected))
    }
  })

  test('returns 32 bytes', async () => {
    const key = await deriveFileKey(ROOT_KEY, PLAINTEXT_SHA256)
    expect(key).toBeInstanceOf(Uint8Array)
    expect(key.length).toBe(32)
  })

  test('is deterministic', async () => {
    const a = await deriveFileKey(ROOT_KEY, PLAINTEXT_SHA256)
    const b = await deriveFileKey(ROOT_KEY, PLAINTEXT_SHA256)
    expect(toHex(a)).toBe(toHex(b))
  })

  // Cross-user isolation: the same file under two accounts must never share a key.
  test('a different root key yields a different file key', async () => {
    const a = await deriveFileKey(ROOT_KEY, PLAINTEXT_SHA256)
    const b = await deriveFileKey(new Uint8Array(32).fill(0xff), PLAINTEXT_SHA256)
    expect(toHex(a)).not.toBe(toHex(b))
  })

  test('a different plaintext digest yields a different file key', async () => {
    const other = new Uint8Array(PLAINTEXT_SHA256)
    other[0] ^= 0x01
    const a = await deriveFileKey(ROOT_KEY, PLAINTEXT_SHA256)
    const b = await deriveFileKey(ROOT_KEY, other)
    expect(toHex(a)).not.toBe(toHex(b))
  })

  test('rejects a root key that is not 32 bytes', async () => {
    await expect(deriveFileKey(new Uint8Array(16), PLAINTEXT_SHA256)).rejects.toBeInstanceOf(RangeError)
    await expect(deriveFileKey(new Uint8Array(0), PLAINTEXT_SHA256)).rejects.toBeInstanceOf(RangeError)
  })

  test('rejects a digest that is not 32 bytes', async () => {
    await expect(deriveFileKey(ROOT_KEY, new Uint8Array(16))).rejects.toBeInstanceOf(RangeError)
    await expect(deriveFileKey(ROOT_KEY, new Uint8Array(33))).rejects.toBeInstanceOf(RangeError)
  })
})
