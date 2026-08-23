import {
  test,
  expect,
  describe,
} from '@jest/globals'

import {
  deriveContentId,
  deriveContentIdE2E,
} from '../src'

// Vectors computed once with node:crypto (independent of the WebCrypto implementation under test):
//   plaintext = utf8('cardinal-secure-backups-test-vector')
//   sha256(plaintext)                       = SHA256_HEX
//   hmac-sha256(ROOT_KEY_A, sha256 bytes)   = HMAC_A
//   hmac-sha256(ROOT_KEY_B, sha256 bytes)   = HMAC_B
const SHA256_HEX = '64aeebdba8e6193f956add8e26ef6169f0d5019da8bff126ac60e54d28095b17'
const ROOT_KEY_A = Uint8Array.from({ length: 32 }, (_unused, i) => i)
const ROOT_KEY_B = new Uint8Array(32).fill(0xff)
const HMAC_A = '7edbf4171d8ba363ce6f4f99765125e2abb97351e7b433f573802f7cd0258fea'
const HMAC_B = '6fb82e4ceedc1fc6c36c3c2598083d11bdf5a31aecb22fc2a9ee3adba8adcae7'

describe('deriveContentId (plain backups)', () => {
  test('returns the plaintext sha256 unchanged', async () => {
    await expect(deriveContentId(SHA256_HEX)).resolves.toBe(SHA256_HEX)
  })

  test('normalizes uppercase hex to lowercase', async () => {
    await expect(deriveContentId(SHA256_HEX.toUpperCase())).resolves.toBe(SHA256_HEX)
  })

  test('rejects anything that is not a 64-character hex digest', async () => {
    await expect(deriveContentId('')).rejects.toBeInstanceOf(RangeError)
    await expect(deriveContentId('deadbeef')).rejects.toBeInstanceOf(RangeError)
    await expect(deriveContentId(`${SHA256_HEX}00`)).rejects.toBeInstanceOf(RangeError)
    await expect(deriveContentId(`zz${SHA256_HEX.slice(2)}`)).rejects.toBeInstanceOf(RangeError)
  })
})

describe('deriveContentIdE2E (end-to-end encrypted backups)', () => {
  test('matches the pinned HMAC-SHA256 vector', async () => {
    await expect(deriveContentIdE2E(ROOT_KEY_A, SHA256_HEX)).resolves.toBe(HMAC_A)
  })

  test('normalizes uppercase hex input to the same result', async () => {
    await expect(deriveContentIdE2E(ROOT_KEY_A, SHA256_HEX.toUpperCase())).resolves.toBe(HMAC_A)
  })

  test('is deterministic within one root key', async () => {
    const first = await deriveContentIdE2E(ROOT_KEY_A, SHA256_HEX)
    const second = await deriveContentIdE2E(ROOT_KEY_A, SHA256_HEX)
    expect(first).toBe(second)
  })

  // Cross-user dedupe isolation: the same plaintext must not produce the same blob name for
  // two different users, otherwise the server learns which accounts hold identical files.
  test('two root keys produce different content IDs for the same plaintext hash', async () => {
    const withA = await deriveContentIdE2E(ROOT_KEY_A, SHA256_HEX)
    const withB = await deriveContentIdE2E(ROOT_KEY_B, SHA256_HEX)
    expect(withB).toBe(HMAC_B)
    expect(withA).not.toBe(withB)
  })

  test('never leaks the plaintext hash', async () => {
    const id = await deriveContentIdE2E(ROOT_KEY_A, SHA256_HEX)
    expect(id).not.toBe(SHA256_HEX)
    expect(id).toMatch(/^[0-9a-f]{64}$/)
  })

  test('rejects a root key that is not 32 bytes', async () => {
    await expect(deriveContentIdE2E(new Uint8Array(16), SHA256_HEX)).rejects.toBeInstanceOf(RangeError)
    await expect(deriveContentIdE2E(new Uint8Array(0), SHA256_HEX)).rejects.toBeInstanceOf(RangeError)
  })

  test('rejects a malformed digest', async () => {
    await expect(deriveContentIdE2E(ROOT_KEY_A, 'deadbeef')).rejects.toBeInstanceOf(RangeError)
  })
})
