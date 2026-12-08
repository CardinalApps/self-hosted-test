import {
  CHUNK_SIZE,
  FILE_CIPHER_FORMAT_VERSION,
  FILE_KEY_BYTES,
  GCM_NONCE_BYTES,
  GCM_TAG_BYTES,
} from '../constants'
import { assertByteLength, toFreshBuffer } from '../encoding'
import { ChunkAuthenticationError, CiphertextTruncatedError } from '../errors'
import type { ByteSource } from '../types'

// Chunked AES-256-GCM. The layout is deliberately frame-free: every sealed chunk is exactly
// CHUNK_SIZE + 16 bytes except the last, so a reader needs no length prefixes and a writer emits
// nothing that depends on the file's total size (which it may not know yet).
//
// A file always ends with a chunk whose AAD says isFinal, even when that chunk is empty. That rule
// is what turns "the download stopped early" into a detectable event instead of a shorter file, and
// it also means a full-size chunk is never the last one — which is how the reader tells them apart.
//
// The nonce is derived from the chunk index rather than random. Reusing a nonce is catastrophic for
// GCM, and this is safe only because the file key is unique per plaintext: the same key never seals
// two different files. It is also what makes the ciphertext reproducible, so deduplication still
// works after encryption.

const SEALED_CHUNK_SIZE = CHUNK_SIZE + GCM_TAG_BYTES

// ascii 'cbf1' — 4 fixed bytes ahead of the 64-bit big-endian chunk index.
const NONCE_PREFIX = Uint8Array.from([0x63, 0x62, 0x66, 0x31])

// version || uint64be(chunkIndex) || isFinal
const AAD_BYTES = 10

export function encryptFile(fileKey: Uint8Array, plaintext: ByteSource | Uint8Array): AsyncGenerator<Uint8Array> {
  return sealChunks(fileKey, plaintext)
}

export function decryptFile(fileKey: Uint8Array, ciphertext: ByteSource | Uint8Array): AsyncGenerator<Uint8Array> {
  return openChunks(fileKey, ciphertext)
}

// How many bytes a plaintext of this size occupies once encrypted, for quota and progress maths.
export function ciphertextLength(plaintextLength: number): number {
  if (!Number.isInteger(plaintextLength) || plaintextLength < 0) {
    throw new RangeError(`ciphertextLength: plaintextLength must be a non-negative integer (got ${plaintextLength})`)
  }
  return plaintextLength + (Math.floor(plaintextLength / CHUNK_SIZE) + 1) * GCM_TAG_BYTES
}

async function *sealChunks(fileKey: Uint8Array, plaintext: ByteSource | Uint8Array): AsyncGenerator<Uint8Array> {
  const key = await importFileKey(fileKey, 'encrypt')
  const buffer = new Uint8Array(CHUNK_SIZE)
  let filled = 0
  let index = 0

  for await (const piece of pieces(plaintext)) {
    let offset = 0
    while (offset < piece.length) {
      const take = Math.min(CHUNK_SIZE - filled, piece.length - offset)
      buffer.set(piece.subarray(offset, offset + take), filled)
      filled += take
      offset += take

      if (filled === CHUNK_SIZE) {
        yield await seal(key, index++, false, buffer)
        filled = 0
      }
    }
  }

  yield await seal(key, index, true, buffer.subarray(0, filled))
}

async function *openChunks(fileKey: Uint8Array, ciphertext: ByteSource | Uint8Array): AsyncGenerator<Uint8Array> {
  const key = await importFileKey(fileKey, 'decrypt')
  const buffer = new Uint8Array(SEALED_CHUNK_SIZE)
  let filled = 0
  let index = 0

  for await (const piece of pieces(ciphertext)) {
    let offset = 0
    while (offset < piece.length) {
      const take = Math.min(SEALED_CHUNK_SIZE - filled, piece.length - offset)
      buffer.set(piece.subarray(offset, offset + take), filled)
      filled += take
      offset += take

      // A full-size chunk can never be the final one, so it is safe to open before knowing whether
      // more bytes follow. Trailing bytes after a genuine final chunk end up here too and fail.
      if (filled === SEALED_CHUNK_SIZE) {
        yield await open(key, index++, false, buffer)
        filled = 0
      }
    }
  }

  if (filled < GCM_TAG_BYTES) {
    throw new CiphertextTruncatedError(
      filled === 0
        ? `ciphertext ended after ${index} chunk(s) with no final chunk`
        : `ciphertext ended ${filled} bytes into chunk ${index}, before its authentication tag`,
    )
  }

  yield await open(key, index, true, buffer.subarray(0, filled))
}

async function seal(
  key: CryptoKey,
  index: number,
  isFinal: boolean,
  plaintext: Uint8Array<ArrayBuffer>,
): Promise<Uint8Array> {
  const sealed = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: chunkNonce(index), additionalData: chunkAad(index, isFinal) },
    key,
    plaintext,
  )
  return new Uint8Array(sealed)
}

async function open(
  key: CryptoKey,
  index: number,
  isFinal: boolean,
  sealed: Uint8Array<ArrayBuffer>,
): Promise<Uint8Array> {
  try {
    const plaintext = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: chunkNonce(index), additionalData: chunkAad(index, isFinal) },
      key,
      sealed,
    )
    return new Uint8Array(plaintext)
  } catch (err) {
    throw new ChunkAuthenticationError(`ciphertext chunk ${index} failed authentication`, { cause: err })
  }
}

async function importFileKey(fileKey: Uint8Array, usage: KeyUsage): Promise<CryptoKey> {
  assertByteLength(fileKey, FILE_KEY_BYTES, 'fileKey')
  return crypto.subtle.importKey('raw', toFreshBuffer(fileKey), { name: 'AES-GCM' }, false, [usage])
}

// A Uint8Array is itself iterable — over numbers — so a whole-file source has to be recognised
// before it is iterated, or every byte would arrive as a separate non-chunk.
async function *pieces(source: ByteSource | Uint8Array): AsyncGenerator<Uint8Array> {
  if (source instanceof Uint8Array) {
    yield source
    return
  }
  for await (const piece of source) yield piece
}

function chunkNonce(index: number): Uint8Array<ArrayBuffer> {
  const nonce = new Uint8Array(GCM_NONCE_BYTES)
  nonce.set(NONCE_PREFIX, 0)
  writeUint64Be(nonce, NONCE_PREFIX.length, index)
  return nonce
}

function chunkAad(index: number, isFinal: boolean): Uint8Array<ArrayBuffer> {
  const aad = new Uint8Array(AAD_BYTES)
  aad[0] = FILE_CIPHER_FORMAT_VERSION
  writeUint64Be(aad, 1, index)
  aad[AAD_BYTES - 1] = isFinal ? 1 : 0
  return aad
}

function writeUint64Be(target: Uint8Array<ArrayBuffer>, offset: number, value: number): void {
  new DataView(target.buffer, target.byteOffset, target.byteLength).setBigUint64(offset, BigInt(value), false)
}
