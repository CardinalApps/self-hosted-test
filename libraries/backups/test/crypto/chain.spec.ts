import { createHash } from 'node:crypto'

import {
  test,
  expect,
  describe,
} from '@jest/globals'

import {
  ChunkAuthenticationError,
  createRecoveryKit,
  decryptFile,
  deriveContentIdE2E,
  deriveFileKey,
  deriveKek,
  encryptFile,
  generateRootKey,
  parseRecoveryKit,
  unwrapRootKey,
  wrapRootKey,
} from '../../src'
import type { Argon2idParams } from '../../src'

// Walks the whole end-to-end path the backup and restore jobs will walk, at a toy Argon2 cost.
const PARAMS: Argon2idParams = {
  memoryKiB: 64,
  iterations: 1,
  parallelism: 1,
  salt: Uint8Array.from({ length: 16 }, (_unused, i) => i * 3),
}

const PASSPHRASE = 'a passphrase the user will forget'
const FILE = new TextEncoder().encode('the quick brown fox jumps over the lazy dog'.repeat(500))

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

function sha256(bytes: Uint8Array): Uint8Array {
  return new Uint8Array(createHash('sha256').update(bytes).digest())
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

async function encryptWithRootKey(rootKey: Uint8Array, plaintext: Uint8Array): Promise<Uint8Array> {
  return concat(encryptFile(await deriveFileKey(rootKey, sha256(plaintext)), [plaintext]))
}

describe('setup, backup, restore', () => {
  test('a passphrase alone restores the file', async () => {
    const rootKey = generateRootKey()
    const kek = await deriveKek(PASSPHRASE, PARAMS)
    const blob = await wrapRootKey(rootKey, kek, PARAMS)
    const ciphertext = await encryptWithRootKey(rootKey, FILE)

    // Restore, holding nothing but the passphrase and the two blobs.
    const recovered = await unwrapRootKey(blob, PASSPHRASE)
    const fileKey = await deriveFileKey(recovered, sha256(FILE))
    const plaintext = await concat(decryptFile(fileKey, [ciphertext]))

    expect(toHex(plaintext)).toBe(toHex(FILE))
  })

  // The kit is a complete bypass of the passphrase; that is the whole point of it, and the reason
  // the setup UI warns about it as bluntly as it does.
  test('a recovery kit alone restores the file, with no passphrase involved', async () => {
    const rootKey = generateRootKey()
    const kit = createRecoveryKit(rootKey, {
      backupId: 'bk_123',
      backupName: 'Family Photos',
      createdAt: '2026-08-23T17:04:05.678Z',
    })
    const ciphertext = await encryptWithRootKey(rootKey, FILE)

    const recovered = parseRecoveryKit(kit).rootKey
    const fileKey = await deriveFileKey(recovered, sha256(FILE))

    expect(toHex(await concat(decryptFile(fileKey, [ciphertext])))).toBe(toHex(FILE))
  })
})

describe('determinism and cross-account isolation', () => {
  test('the same root key and plaintext always produce identical ciphertext', async () => {
    const rootKey = generateRootKey()
    const first = await encryptWithRootKey(rootKey, FILE)
    const second = await encryptWithRootKey(rootKey, FILE)

    expect(toHex(first)).toBe(toHex(second))
  })

  // Deduplication may collapse identical files inside one backup and nowhere else: two accounts
  // holding the same file must produce different blob names AND different bytes.
  test('two root keys share neither content ID nor ciphertext for the same file', async () => {
    const mine = generateRootKey()
    const theirs = generateRootKey()
    const digest = toHex(sha256(FILE))

    expect(await deriveContentIdE2E(mine, digest)).not.toBe(await deriveContentIdE2E(theirs, digest))
    expect(toHex(await encryptWithRootKey(mine, FILE)))
      .not.toBe(toHex(await encryptWithRootKey(theirs, FILE)))
  })

  test('another account cannot decrypt this ciphertext', async () => {
    const ciphertext = await encryptWithRootKey(generateRootKey(), FILE)
    const strangerKey = await deriveFileKey(generateRootKey(), sha256(FILE))

    await expect(concat(decryptFile(strangerKey, [ciphertext]))).rejects.toBeInstanceOf(ChunkAuthenticationError)
  })

  // A single edited byte must change the file key, not just the ciphertext, or the edited file
  // would be sealed under a key that has already been used for different plaintext.
  test('editing one byte changes the file key', async () => {
    const rootKey = generateRootKey()
    const edited = new Uint8Array(FILE)
    edited[7] ^= 0x01

    const before = await deriveFileKey(rootKey, sha256(FILE))
    const after = await deriveFileKey(rootKey, sha256(edited))

    expect(toHex(before)).not.toBe(toHex(after))
  })
})
