import { createHash } from 'node:crypto'

import {
  test,
  expect,
  describe,
} from '@jest/globals'

import {
  CHUNK_SIZE,
  ChunkAuthenticationError,
  CiphertextTruncatedError,
  FILE_CIPHER_FORMAT_VERSION,
  ciphertextLength,
  decryptFile,
  encryptFile,
} from '../../src'

// Wire-format freeze. Every pinned value below was produced once by a standalone Node script that
// re-implements the format with node:crypto's `createCipheriv('aes-256-gcm')` — a different AES-GCM
// implementation from the WebCrypto path under test — using the frozen construction:
//   nonce = ascii('cbf1') || uint64be(chunkIndex)
//   aad   = [formatVersion] || uint64be(chunkIndex) || [isFinal ? 1 : 0]
//   ciphertext = concat over chunks of (gcm body || 16-byte tag), full chunks first, then a final
//                chunk (possibly zero-length) whose AAD has isFinal set.
// FILE_KEY is the HKDF vector pinned in file-key.spec.ts. If nonce derivation, AAD encoding,
// chunking, or the format version ever change, these tests fail.
const FILE_KEY = hexToBytes('0fc98c3251ba78fed110a7d0b716550fa5a33be8720bb1c3d40271d02a5f8479')
const SMALL_PLAINTEXT = new TextEncoder().encode('cardinal secure backups wire format v1')
const SMALL_CIPHERTEXT
  = '8c1b8b413be5f66846764eec4792a93cbb201e03c9a3515ad6cdbb9578121656fd144349c3df5f8372c2c44f140b7159c5fb9f695b31'
const EMPTY_CIPHERTEXT = '769dc6490ff97343ac6d2253baf52897'

// A two-chunk file (one full chunk plus a short final chunk), pinned by digest rather than hex.
const MULTI_SIZE = CHUNK_SIZE + 1000
const MULTI_CIPHERTEXT_LENGTH = 8_389_640
const MULTI_CIPHERTEXT_SHA256 = '71a6c9b2bbe3cc372348341d9530f7332d8ceea3c6a9f2ed36403699b93fc90f'

const OTHER_KEY = new Uint8Array(32).fill(0xab)

function hexToBytes(hex: string): Uint8Array {
  const out = new Uint8Array(hex.length / 2)
  for (let i = 0; i < out.length; i++) out[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16)
  return out
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

function sha256Hex(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex')
}

// Deterministic filler so the multi-chunk vector can be regenerated from this description alone.
function pattern(size: number): Uint8Array {
  const out = new Uint8Array(size)
  for (let i = 0; i < size; i++) out[i] = (i * 37 + 11) & 0xff
  return out
}

async function concat(source: AsyncIterable<Uint8Array>): Promise<Uint8Array> {
  const chunks: Uint8Array[] = []
  let total = 0
  for await (const chunk of source) {
    chunks.push(chunk)
    total += chunk.length
  }
  const out = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) {
    out.set(chunk, offset)
    offset += chunk.length
  }
  return out
}

function feed(bytes: Uint8Array, pieceSize: number): AsyncGenerator<Uint8Array> {
  return (async function *() {
    for (let i = 0; i < bytes.length; i += pieceSize) yield bytes.subarray(i, i + pieceSize)
  })()
}

describe('constants', () => {
  test('CHUNK_SIZE is 8 MiB and the format version is pinned', () => {
    expect(CHUNK_SIZE).toBe(8 * 1024 * 1024)
    expect(FILE_CIPHER_FORMAT_VERSION).toBe(1)
  })
})

describe('fixed wire-format vectors', () => {
  test('a small file encrypts to the pinned ciphertext', async () => {
    const ct = await concat(encryptFile(FILE_KEY, [SMALL_PLAINTEXT]))
    expect(toHex(ct)).toBe(SMALL_CIPHERTEXT)
  })

  // An empty file still gets a sealed final chunk, so its ciphertext is exactly one GCM tag.
  test('an empty file encrypts to the pinned 16-byte ciphertext', async () => {
    const ct = await concat(encryptFile(FILE_KEY, []))
    expect(toHex(ct)).toBe(EMPTY_CIPHERTEXT)
    expect(ct.length).toBe(16)
  })

  test('a two-chunk file encrypts to the pinned digest', async () => {
    const ct = await concat(encryptFile(FILE_KEY, [pattern(MULTI_SIZE)]))
    expect(ct.length).toBe(MULTI_CIPHERTEXT_LENGTH)
    expect(sha256Hex(ct)).toBe(MULTI_CIPHERTEXT_SHA256)
  }, 60_000)

  test('the pinned ciphertexts decrypt back to their plaintexts', async () => {
    const small = await concat(decryptFile(FILE_KEY, [hexToBytes(SMALL_CIPHERTEXT)]))
    expect(toHex(small)).toBe(toHex(SMALL_PLAINTEXT))

    const empty = await concat(decryptFile(FILE_KEY, [hexToBytes(EMPTY_CIPHERTEXT)]))
    expect(empty.length).toBe(0)
  })
})

describe('round trips at the chunk boundaries', () => {
  test.each([
    ['0 bytes', 0],
    ['1 byte', 1],
    ['CHUNK_SIZE - 1', CHUNK_SIZE - 1],
    ['exactly CHUNK_SIZE', CHUNK_SIZE],
    ['CHUNK_SIZE + 1', CHUNK_SIZE + 1],
  ])('%s round-trips byte for byte', async (_label, size) => {
    const plaintext = pattern(size)
    const ct = await concat(encryptFile(FILE_KEY, [plaintext]))
    const back = await concat(decryptFile(FILE_KEY, [ct]))

    expect(back.length).toBe(size)
    expect(sha256Hex(back)).toBe(sha256Hex(plaintext))
  }, 60_000)

  test('a multi-chunk file (~3.5 chunks) round-trips byte for byte', async () => {
    const size = Math.floor(CHUNK_SIZE * 3.5)
    const plaintext = pattern(size)
    const ct = await concat(encryptFile(FILE_KEY, feed(plaintext, 1024 * 1024)))
    const back = await concat(decryptFile(FILE_KEY, feed(ct, 512 * 1024)))

    expect(back.length).toBe(size)
    expect(sha256Hex(back)).toBe(sha256Hex(plaintext))
  }, 120_000)

  test('a plain Uint8Array is accepted as a whole-file source', async () => {
    const ct = await concat(encryptFile(FILE_KEY, SMALL_PLAINTEXT))
    expect(toHex(ct)).toBe(SMALL_CIPHERTEXT)
    expect(toHex(await concat(decryptFile(FILE_KEY, ct)))).toBe(toHex(SMALL_PLAINTEXT))
  })

  test('the ciphertext is independent of how the plaintext stream is chunked', async () => {
    const plaintext = pattern(CHUNK_SIZE + 4321)
    const wholeHog = await concat(encryptFile(FILE_KEY, [plaintext]))
    const dribbled = await concat(encryptFile(FILE_KEY, feed(plaintext, 997)))
    expect(sha256Hex(dribbled)).toBe(sha256Hex(wholeHog))
  }, 60_000)
})

describe('ciphertextLength', () => {
  test.each([
    0,
    1,
    CHUNK_SIZE - 1,
    CHUNK_SIZE,
    CHUNK_SIZE + 1,
  ])('predicts the encrypted size of a %i-byte file', async (size) => {
    const ct = await concat(encryptFile(FILE_KEY, [pattern(size)]))
    expect(ciphertextLength(size)).toBe(ct.length)
  }, 60_000)

  test('rejects a negative or fractional length', () => {
    expect(() => ciphertextLength(-1)).toThrow(RangeError)
    expect(() => ciphertextLength(1.5)).toThrow(RangeError)
  })
})

describe('determinism', () => {
  test('the same key and plaintext always produce identical ciphertext', async () => {
    const plaintext = pattern(100_000)
    const first = await concat(encryptFile(FILE_KEY, [plaintext]))
    const second = await concat(encryptFile(FILE_KEY, [plaintext]))
    expect(toHex(first)).toBe(toHex(second))
  })

  // Deduplication may only ever collapse identical files inside one backup, never across accounts.
  test('a different file key produces different ciphertext for the same plaintext', async () => {
    const first = await concat(encryptFile(FILE_KEY, [SMALL_PLAINTEXT]))
    const second = await concat(encryptFile(OTHER_KEY, [SMALL_PLAINTEXT]))
    expect(toHex(first)).not.toBe(toHex(second))
  })
})

describe('decryption rejections', () => {
  async function collectUntilThrow(source: AsyncIterable<Uint8Array>): Promise<{ bytes: number, error: unknown }> {
    let bytes = 0
    try {
      for await (const chunk of source) bytes += chunk.length
      return { bytes, error: undefined }
    } catch (error) {
      return { bytes, error }
    }
  }

  test('the wrong key throws ChunkAuthenticationError', async () => {
    const ct = await concat(encryptFile(FILE_KEY, [SMALL_PLAINTEXT]))
    await expect(concat(decryptFile(OTHER_KEY, [ct]))).rejects.toBeInstanceOf(ChunkAuthenticationError)
  })

  test('a flipped byte in an early chunk throws before yielding that chunk', async () => {
    const plaintext = pattern(MULTI_SIZE)
    const ct = await concat(encryptFile(FILE_KEY, [plaintext]))
    ct[128] ^= 0x01

    const { bytes, error } = await collectUntilThrow(decryptFile(FILE_KEY, [ct]))
    expect(error).toBeInstanceOf(ChunkAuthenticationError)
    // The tampered chunk is chunk 0, so nothing at all may have been yielded.
    expect(bytes).toBe(0)
  }, 60_000)

  test('a flipped byte in the final chunk throws ChunkAuthenticationError', async () => {
    const plaintext = pattern(MULTI_SIZE)
    const ct = await concat(encryptFile(FILE_KEY, [plaintext]))
    ct[ct.length - 1] ^= 0x01

    const { bytes, error } = await collectUntilThrow(decryptFile(FILE_KEY, [ct]))
    expect(error).toBeInstanceOf(ChunkAuthenticationError)
    // The first chunk is authentic, so it may be yielded before the tampering is reached.
    expect(bytes).toBe(CHUNK_SIZE)
  }, 60_000)

  test('swapping two whole chunks is rejected', async () => {
    const plaintext = pattern(CHUNK_SIZE * 2 + 10)
    const ct = await concat(encryptFile(FILE_KEY, [plaintext]))
    const sealed = CHUNK_SIZE + 16
    const swapped = new Uint8Array(ct)
    swapped.set(ct.subarray(sealed, sealed * 2), 0)
    swapped.set(ct.subarray(0, sealed), sealed)

    const { bytes, error } = await collectUntilThrow(decryptFile(FILE_KEY, [swapped]))
    expect(error).toBeInstanceOf(ChunkAuthenticationError)
    expect(bytes).toBe(0)
  }, 120_000)

  test('dropping the final chunk throws CiphertextTruncatedError, never a short file', async () => {
    const plaintext = pattern(MULTI_SIZE)
    const ct = await concat(encryptFile(FILE_KEY, [plaintext]))
    const withoutFinal = ct.subarray(0, CHUNK_SIZE + 16)

    const { bytes, error } = await collectUntilThrow(decryptFile(FILE_KEY, [withoutFinal]))
    expect(error).toBeInstanceOf(CiphertextTruncatedError)
    expect(bytes).toBe(CHUNK_SIZE)
  }, 60_000)

  test('an entirely empty ciphertext throws CiphertextTruncatedError', async () => {
    await expect(concat(decryptFile(FILE_KEY, []))).rejects.toBeInstanceOf(CiphertextTruncatedError)
  })

  test('a ciphertext shorter than one authentication tag throws CiphertextTruncatedError', async () => {
    const ct = await concat(encryptFile(FILE_KEY, [SMALL_PLAINTEXT]))
    await expect(concat(decryptFile(FILE_KEY, [ct.subarray(0, 8)])))
      .rejects.toBeInstanceOf(CiphertextTruncatedError)
  })

  test('truncating mid-chunk is rejected', async () => {
    const ct = await concat(encryptFile(FILE_KEY, [SMALL_PLAINTEXT]))
    await expect(concat(decryptFile(FILE_KEY, [ct.subarray(0, ct.length - 4)])))
      .rejects.toBeInstanceOf(ChunkAuthenticationError)
  })

  test('appending garbage after the final chunk is rejected', async () => {
    const ct = await concat(encryptFile(FILE_KEY, [SMALL_PLAINTEXT]))
    const extended = new Uint8Array(ct.length + 32)
    extended.set(ct, 0)
    extended.set(new Uint8Array(32).fill(0x5a), ct.length)

    await expect(concat(decryptFile(FILE_KEY, [extended]))).rejects.toBeInstanceOf(ChunkAuthenticationError)
  })

  test('appending a whole extra sealed chunk after the final chunk is rejected', async () => {
    const ct = await concat(encryptFile(FILE_KEY, [SMALL_PLAINTEXT]))
    const extended = new Uint8Array(ct.length * 2)
    extended.set(ct, 0)
    extended.set(ct, ct.length)

    await expect(concat(decryptFile(FILE_KEY, [extended]))).rejects.toBeInstanceOf(ChunkAuthenticationError)
  })
})

describe('streaming behaviour', () => {
  const SIZE = CHUNK_SIZE * 3 + 5
  const PIECE = 1024 * 1024

  test('the encryptor emits before the whole plaintext has been produced', async () => {
    const plaintext = pattern(SIZE)
    let produced = 0
    let producedWhenFirstEmitted = -1

    async function *source() {
      for (let i = 0; i < plaintext.length; i += PIECE) {
        produced++
        yield plaintext.subarray(i, i + PIECE)
      }
    }

    let emitted = 0
    for await (const chunk of encryptFile(FILE_KEY, source())) {
      if (emitted === 0) producedWhenFirstEmitted = produced
      emitted++
      expect(chunk.length).toBeGreaterThan(0)
    }

    expect(emitted).toBe(4)
    expect(producedWhenFirstEmitted).toBeGreaterThan(0)
    expect(producedWhenFirstEmitted).toBeLessThan(produced)
  }, 120_000)

  test('the decryptor yields plaintext before the whole ciphertext has arrived', async () => {
    const plaintext = pattern(SIZE)
    const ct = await concat(encryptFile(FILE_KEY, [plaintext]))
    let fed = 0
    let fedWhenFirstYielded = -1

    async function *source() {
      for (let i = 0; i < ct.length; i += PIECE) {
        fed++
        yield ct.subarray(i, i + PIECE)
      }
    }

    let yielded = 0
    let total = 0
    for await (const chunk of decryptFile(FILE_KEY, source())) {
      if (yielded === 0) fedWhenFirstYielded = fed
      yielded++
      total += chunk.length
    }

    expect(total).toBe(SIZE)
    expect(fedWhenFirstYielded).toBeGreaterThan(0)
    expect(fedWhenFirstYielded).toBeLessThan(fed)
  }, 120_000)

  test('the encryptor stops pulling when the consumer breaks out early', async () => {
    let produced = 0

    async function *source() {
      for (let i = 0; i < 100; i++) {
        produced++
        yield pattern(PIECE)
      }
    }

    for await (const chunk of encryptFile(FILE_KEY, source())) {
      expect(chunk.length).toBe(CHUNK_SIZE + 16)
      break
    }

    expect(produced).toBeLessThan(100)
  }, 120_000)
})

describe('key validation', () => {
  test('encryptFile rejects a file key that is not 32 bytes', async () => {
    await expect(concat(encryptFile(new Uint8Array(16), [SMALL_PLAINTEXT]))).rejects.toBeInstanceOf(RangeError)
  })

  test('decryptFile rejects a file key that is not 32 bytes', async () => {
    await expect(concat(decryptFile(new Uint8Array(16), [hexToBytes(EMPTY_CIPHERTEXT)])))
      .rejects.toBeInstanceOf(RangeError)
  })
})
