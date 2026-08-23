import {
  test,
  expect,
  describe,
} from '@jest/globals'

import {
  ARGON2ID_SALT_BYTES,
  DEFAULT_ARGON2ID_PARAMS,
  defaultArgon2idParams,
  deriveKek,
  generateArgon2idSalt,
} from '../../src'
import type { Argon2idParams } from '../../src'

// ARGON2ID_KEK was produced once by @noble/hashes 2.3.0 (pure-JS Argon2, entirely independent of
// the hash-wasm WASM build under test). That implementation was first checked against the RFC 9106
// section 5.3 Argon2id test vector, which it reproduces exactly; it was then run as:
//   argon2id(utf8('cardinal-secure-backups-test-passphrase'), Uint8Array[0x00..0x0f],
//            { t: 3, m: 65536, p: 1, dkLen: 32, version: 0x13 })
// The test therefore fails if hash-wasm regresses or if the pinned cost parameters ever drift.
const PASSPHRASE = 'cardinal-secure-backups-test-passphrase'
const SALT = Uint8Array.from({ length: 16 }, (_unused, i) => i)
const ARGON2ID_KEK = '66225ba60d69bd26682b25c7b1e5faade78af2fb4c67dfe47d27b6e2efe436e0'

const PINNED: Argon2idParams = { ...DEFAULT_ARGON2ID_PARAMS, salt: SALT }

// Argon2 is deliberately slow, so everything that isn't the pinned vector uses a toy cost.
const CHEAP: Argon2idParams = { memoryKiB: 64, iterations: 1, parallelism: 1, salt: SALT }

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

describe('DEFAULT_ARGON2ID_PARAMS', () => {
  // Changing these silently would leave every previously wrapped key underprotected with no visible
  // symptom, so the chosen cost is pinned here as well as by the vector above.
  test('pins the chosen cost parameters', () => {
    expect(DEFAULT_ARGON2ID_PARAMS).toEqual({ memoryKiB: 65536, iterations: 3, parallelism: 1 })
  })

  test('meets the OWASP minimum for Argon2id (>= 19 MiB, >= 2 iterations)', () => {
    expect(DEFAULT_ARGON2ID_PARAMS.memoryKiB).toBeGreaterThanOrEqual(19456)
    expect(DEFAULT_ARGON2ID_PARAMS.iterations).toBeGreaterThanOrEqual(2)
  })
})

describe('generateArgon2idSalt', () => {
  test('returns 16 random bytes', () => {
    const salt = generateArgon2idSalt()
    expect(salt).toBeInstanceOf(Uint8Array)
    expect(salt.length).toBe(ARGON2ID_SALT_BYTES)
    expect(ARGON2ID_SALT_BYTES).toBe(16)
  })

  test('never repeats', () => {
    expect(toHex(generateArgon2idSalt())).not.toBe(toHex(generateArgon2idSalt()))
  })
})

describe('defaultArgon2idParams', () => {
  test('combines the pinned cost with a fresh salt', () => {
    const a = defaultArgon2idParams()
    const b = defaultArgon2idParams()

    expect(a.memoryKiB).toBe(DEFAULT_ARGON2ID_PARAMS.memoryKiB)
    expect(a.iterations).toBe(DEFAULT_ARGON2ID_PARAMS.iterations)
    expect(a.parallelism).toBe(DEFAULT_ARGON2ID_PARAMS.parallelism)
    expect(a.salt.length).toBe(ARGON2ID_SALT_BYTES)
    expect(toHex(a.salt)).not.toBe(toHex(b.salt))
  })
})

describe('deriveKek', () => {
  test('matches the pinned Argon2id vector at the default cost', async () => {
    const kek = await deriveKek(PASSPHRASE, PINNED)
    expect(toHex(kek)).toBe(ARGON2ID_KEK)
  }, 30_000)

  test('returns 32 bytes', async () => {
    const kek = await deriveKek(PASSPHRASE, CHEAP)
    expect(kek).toBeInstanceOf(Uint8Array)
    expect(kek.length).toBe(32)
  })

  test('is deterministic for the same passphrase and parameters', async () => {
    const first = await deriveKek(PASSPHRASE, CHEAP)
    const second = await deriveKek(PASSPHRASE, CHEAP)
    expect(toHex(first)).toBe(toHex(second))
  })

  test('a different passphrase yields a different KEK', async () => {
    const a = await deriveKek(PASSPHRASE, CHEAP)
    const b = await deriveKek(`${PASSPHRASE}!`, CHEAP)
    expect(toHex(a)).not.toBe(toHex(b))
  })

  test('a different salt yields a different KEK', async () => {
    const a = await deriveKek(PASSPHRASE, CHEAP)
    const b = await deriveKek(PASSPHRASE, { ...CHEAP, salt: new Uint8Array(16).fill(9) })
    expect(toHex(a)).not.toBe(toHex(b))
  })

  test('a different cost yields a different KEK', async () => {
    const a = await deriveKek(PASSPHRASE, CHEAP)
    const b = await deriveKek(PASSPHRASE, { ...CHEAP, iterations: 2 })
    expect(toHex(a)).not.toBe(toHex(b))
  })

  // A passphrase typed on macOS can arrive decomposed and on Windows composed. Without
  // normalization the same typed characters would derive two different keys and lock the user out.
  test('normalizes the passphrase so composed and decomposed spellings agree', async () => {
    const composed = 'naïve résumé'.normalize('NFC')
    const decomposed = composed.normalize('NFD')
    expect(composed).not.toBe(decomposed)

    const a = await deriveKek(composed, CHEAP)
    const b = await deriveKek(decomposed, CHEAP)
    expect(toHex(a)).toBe(toHex(b))
  })

  test('rejects an empty passphrase', async () => {
    await expect(deriveKek('', CHEAP)).rejects.toBeInstanceOf(RangeError)
  })

  test('rejects a salt that is not 16 bytes', async () => {
    await expect(deriveKek(PASSPHRASE, { ...CHEAP, salt: new Uint8Array(8) })).rejects.toBeInstanceOf(RangeError)
    await expect(deriveKek(PASSPHRASE, { ...CHEAP, salt: new Uint8Array(0) })).rejects.toBeInstanceOf(RangeError)
  })

  test.each([
    ['memoryKiB zero', { memoryKiB: 0 }],
    ['memoryKiB fractional', { memoryKiB: 1.5 }],
    ['iterations zero', { iterations: 0 }],
    ['parallelism zero', { parallelism: 0 }],
  ])('rejects %s', async (_label, override) => {
    await expect(deriveKek(PASSPHRASE, { ...CHEAP, ...override })).rejects.toBeInstanceOf(RangeError)
  })
})
