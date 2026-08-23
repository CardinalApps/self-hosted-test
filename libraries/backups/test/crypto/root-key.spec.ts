import {
  test,
  expect,
  describe,
} from '@jest/globals'

import {
  KeyUnwrapError,
  ROOT_KEY_BYTES,
  WRAPPED_KEY_FORMAT_VERSION,
  deriveKek,
  generateRootKey,
  unwrapRootKey,
  wrapRootKey,
} from '../../src'
import type { Argon2idParams } from '../../src'

// A toy Argon2 cost keeps the round-trip suite fast; the real cost is pinned by the KDF vector.
const PARAMS: Argon2idParams = {
  memoryKiB: 64,
  iterations: 1,
  parallelism: 1,
  salt: Uint8Array.from({ length: 16 }, (_unused, i) => i),
}

const PASSPHRASE = 'open sesame, please'

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

function decodeBlob(blob: Uint8Array): Record<string, unknown> {
  return JSON.parse(new TextDecoder().decode(blob)) as Record<string, unknown>
}

function encodeBlob(value: unknown): Uint8Array {
  return new TextEncoder().encode(JSON.stringify(value))
}

async function wrap(rootKey: Uint8Array, passphrase = PASSPHRASE, params = PARAMS): Promise<Uint8Array> {
  return wrapRootKey(rootKey, await deriveKek(passphrase, params), params)
}

describe('generateRootKey', () => {
  test('returns 32 random bytes', () => {
    const key = generateRootKey()
    expect(key).toBeInstanceOf(Uint8Array)
    expect(key.length).toBe(ROOT_KEY_BYTES)
    expect(ROOT_KEY_BYTES).toBe(32)
  })

  test('never repeats', () => {
    expect(toHex(generateRootKey())).not.toBe(toHex(generateRootKey()))
  })

  test('is not all zeroes', () => {
    expect(generateRootKey().some((b) => b !== 0)).toBe(true)
  })
})

describe('wrapRootKey', () => {
  test('produces a versioned JSON blob carrying the Argon2 parameters', async () => {
    const rootKey = generateRootKey()
    const parsed = decodeBlob(await wrap(rootKey))

    expect(parsed.v).toBe(WRAPPED_KEY_FORMAT_VERSION)
    expect(parsed.argon2).toEqual({
      memoryKiB: PARAMS.memoryKiB,
      iterations: PARAMS.iterations,
      parallelism: PARAMS.parallelism,
      salt: expect.any(String),
    })
    expect(typeof parsed.iv).toBe('string')
    expect(typeof parsed.ct).toBe('string')
  })

  // Cardinal stores this blob; it must never contain the key it protects.
  test('never contains the raw root key', async () => {
    const rootKey = generateRootKey()
    const blob = await wrap(rootKey)
    const text = new TextDecoder().decode(blob)

    expect(text).not.toContain(toHex(rootKey))
    expect(text).not.toContain(btoa(String.fromCharCode(...rootKey)))
  })

  test('uses a fresh IV every time, so two wraps of one key differ', async () => {
    const rootKey = generateRootKey()
    const first = decodeBlob(await wrap(rootKey))
    const second = decodeBlob(await wrap(rootKey))

    expect(first.iv).not.toBe(second.iv)
    expect(first.ct).not.toBe(second.ct)
  })

  test('rejects a root key that is not 32 bytes', async () => {
    const kek = await deriveKek(PASSPHRASE, PARAMS)
    await expect(wrapRootKey(new Uint8Array(16), kek, PARAMS)).rejects.toBeInstanceOf(RangeError)
  })

  test('rejects a KEK that is not 32 bytes', async () => {
    await expect(wrapRootKey(generateRootKey(), new Uint8Array(16), PARAMS)).rejects.toBeInstanceOf(RangeError)
  })
})

describe('unwrapRootKey', () => {
  test('round-trips the root key', async () => {
    const rootKey = generateRootKey()
    const blob = await wrap(rootKey)
    await expect(unwrapRootKey(blob, PASSPHRASE).then(toHex)).resolves.toBe(toHex(rootKey))
  })

  test('re-derives the KEK from the parameters embedded in the blob', async () => {
    const rootKey = generateRootKey()
    const params: Argon2idParams = { ...PARAMS, iterations: 2, salt: new Uint8Array(16).fill(7) }
    const blob = await wrap(rootKey, PASSPHRASE, params)

    // No parameters are passed here — the caller only ever holds the passphrase.
    await expect(unwrapRootKey(blob, PASSPHRASE).then(toHex)).resolves.toBe(toHex(rootKey))
  })

  test('a wrong passphrase throws KeyUnwrapError', async () => {
    const blob = await wrap(generateRootKey())
    await expect(unwrapRootKey(blob, 'not the passphrase')).rejects.toBeInstanceOf(KeyUnwrapError)
  })

  // A wrong passphrase and a corrupted blob must be indistinguishable to the caller.
  test('a wrong passphrase and a corrupted blob report the same message', async () => {
    const blob = await wrap(generateRootKey())
    const parsed = decodeBlob(blob)
    const ct = parsed.ct as string
    const corrupted = encodeBlob({ ...parsed, ct: `${ct.slice(0, -2)}${ct.slice(-2) === 'AA' ? 'AB' : 'AA'}` })

    const wrongPass = await unwrapRootKey(blob, 'nope').catch((err: Error) => err)
    const badBlob = await unwrapRootKey(corrupted, PASSPHRASE).catch((err: Error) => err)

    expect(wrongPass).toBeInstanceOf(KeyUnwrapError)
    expect(badBlob).toBeInstanceOf(KeyUnwrapError)
    expect((badBlob as Error).message).toBe((wrongPass as Error).message)
  })

  test('a single flipped ciphertext byte throws KeyUnwrapError', async () => {
    const rootKey = generateRootKey()
    const parsed = decodeBlob(await wrap(rootKey))
    const ct = atob(parsed.ct as string)
    const bytes = Uint8Array.from(ct, (c) => c.charCodeAt(0))
    bytes[0] ^= 0x01

    const tampered = encodeBlob({ ...parsed, ct: btoa(String.fromCharCode(...bytes)) })
    await expect(unwrapRootKey(tampered, PASSPHRASE)).rejects.toBeInstanceOf(KeyUnwrapError)
  })

  test('a tampered salt throws KeyUnwrapError', async () => {
    const parsed = decodeBlob(await wrap(generateRootKey()))
    const argon2 = parsed.argon2 as Record<string, unknown>
    const tampered = encodeBlob({
      ...parsed,
      argon2: { ...argon2, salt: btoa(String.fromCharCode(...new Uint8Array(16).fill(3))) },
    })

    await expect(unwrapRootKey(tampered, PASSPHRASE)).rejects.toBeInstanceOf(KeyUnwrapError)
  })

  test('an unknown blob version throws KeyUnwrapError with a distinct message', async () => {
    const parsed = decodeBlob(await wrap(generateRootKey()))
    const future = encodeBlob({ ...parsed, v: WRAPPED_KEY_FORMAT_VERSION + 1 })

    const err = await unwrapRootKey(future, PASSPHRASE).catch((e: Error) => e)
    expect(err).toBeInstanceOf(KeyUnwrapError)
    expect((err as Error).message).toMatch(/version/i)

    const authFailure = await unwrapRootKey(await wrap(generateRootKey()), 'nope').catch((e: Error) => e)
    expect((err as Error).message).not.toBe((authFailure as Error).message)
  })

  test.each([
    ['not JSON at all', new TextEncoder().encode('definitely not json')],
    ['empty bytes', new Uint8Array(0)],
    ['a JSON array', new TextEncoder().encode('[1,2,3]')],
    ['a JSON string', new TextEncoder().encode('"hello"')],
  ])('%s throws KeyUnwrapError', async (_label, bytes) => {
    await expect(unwrapRootKey(bytes, PASSPHRASE)).rejects.toBeInstanceOf(KeyUnwrapError)
  })

  test.each([
    'argon2',
    'iv',
    'ct',
  ])('a blob missing %s throws KeyUnwrapError', async (field) => {
    const parsed = decodeBlob(await wrap(generateRootKey()))
    delete parsed[field]
    await expect(unwrapRootKey(encodeBlob(parsed), PASSPHRASE)).rejects.toBeInstanceOf(KeyUnwrapError)
  })

  test('a blob with non-base64 fields throws KeyUnwrapError', async () => {
    const parsed = decodeBlob(await wrap(generateRootKey()))
    await expect(unwrapRootKey(encodeBlob({ ...parsed, iv: '!!!!' }), PASSPHRASE))
      .rejects.toBeInstanceOf(KeyUnwrapError)
  })

  test('a blob with nonsense Argon2 parameters throws KeyUnwrapError', async () => {
    const parsed = decodeBlob(await wrap(generateRootKey()))
    const argon2 = parsed.argon2 as Record<string, unknown>
    const broken = encodeBlob({ ...parsed, argon2: { ...argon2, iterations: 0 } })
    await expect(unwrapRootKey(broken, PASSPHRASE)).rejects.toBeInstanceOf(KeyUnwrapError)
  })
})
