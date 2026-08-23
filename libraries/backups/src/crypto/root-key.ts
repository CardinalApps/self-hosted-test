import {
  GCM_NONCE_BYTES,
  KEK_BYTES,
  ROOT_KEY_BYTES,
  WRAPPED_KEY_FORMAT_VERSION,
} from '../constants'
import {
  assertByteLength,
  base64ToBytes,
  bytesToBase64,
  toFreshBuffer,
} from '../encoding'
import { KeyUnwrapError } from '../errors'
import { assertArgon2idParams, deriveKek } from './kdf'
import type { Argon2idParams } from './kdf'

// The root key is the only secret that matters: every file key derives from it, and Cardinal only
// ever holds it wrapped. The wrapped blob is the exact byte content of `keys/<backupId>`.

// A wrong passphrase and a corrupted blob are both a GCM authentication failure and must stay
// indistinguishable — anything more specific would tell an attacker which half they got right.
const AUTH_FAILURE = 'wrapped key could not be opened: wrong passphrase or corrupted blob'

type WrappedKeyBlob = {
  params: Argon2idParams,
  iv: Uint8Array<ArrayBuffer>,
  ct: Uint8Array<ArrayBuffer>,
}

export function generateRootKey(): Uint8Array<ArrayBuffer> {
  return crypto.getRandomValues(new Uint8Array(ROOT_KEY_BYTES))
}

// Takes the KEK rather than the passphrase so setup can derive once — Argon2id at the default cost
// is far too slow to run twice — and reuse it to confirm the passphrase before saving anything.
export async function wrapRootKey(
  rootKey: Uint8Array,
  kek: Uint8Array,
  params: Argon2idParams,
): Promise<Uint8Array> {
  assertByteLength(rootKey, ROOT_KEY_BYTES, 'wrapRootKey: rootKey')
  assertByteLength(kek, KEK_BYTES, 'wrapRootKey: kek')
  assertArgon2idParams(params, 'wrapRootKey')

  const iv = crypto.getRandomValues(new Uint8Array(GCM_NONCE_BYTES))
  const key = await crypto.subtle.importKey('raw', toFreshBuffer(kek), { name: 'AES-GCM' }, false, ['encrypt'])
  const ct = new Uint8Array(
    await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, toFreshBuffer(rootKey)),
  )

  return new TextEncoder().encode(JSON.stringify({
    v: WRAPPED_KEY_FORMAT_VERSION,
    argon2: {
      memoryKiB: params.memoryKiB,
      iterations: params.iterations,
      parallelism: params.parallelism,
      salt: bytesToBase64(params.salt),
    },
    iv: bytesToBase64(iv),
    ct: bytesToBase64(ct),
  }))
}

// Re-derives the KEK from the parameters carried in the blob, so a restoring client needs nothing
// but the passphrase and the bytes it just downloaded.
export async function unwrapRootKey(blob: Uint8Array, passphrase: string): Promise<Uint8Array> {
  if (typeof passphrase !== 'string' || passphrase.length === 0) {
    throw new RangeError('unwrapRootKey: passphrase must be a non-empty string')
  }

  const { params, iv, ct } = parseBlob(blob)
  const kek = await deriveKek(passphrase, params)

  try {
    const key = await crypto.subtle.importKey('raw', toFreshBuffer(kek), { name: 'AES-GCM' }, false, ['decrypt'])
    const rootKey = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ct))
    if (rootKey.length !== ROOT_KEY_BYTES) throw new RangeError('unwrapped key is the wrong length')
    return rootKey
  } catch (err) {
    throw new KeyUnwrapError(AUTH_FAILURE, { cause: err })
  }
}

function parseBlob(blob: Uint8Array): WrappedKeyBlob {
  if (!(blob instanceof Uint8Array)) throw new KeyUnwrapError('wrapped key blob must be bytes')

  let raw: unknown
  try {
    raw = JSON.parse(new TextDecoder().decode(blob))
  } catch (err) {
    throw new KeyUnwrapError('wrapped key blob is not valid JSON', { cause: err })
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    throw new KeyUnwrapError('wrapped key blob is not a JSON object')
  }

  const record = raw as Record<string, unknown>
  if (record.v !== WRAPPED_KEY_FORMAT_VERSION) {
    throw new KeyUnwrapError(`wrapped key blob has unsupported format version ${JSON.stringify(record.v)}`)
  }

  const argon2 = record.argon2
  if (typeof argon2 !== 'object' || argon2 === null) {
    throw new KeyUnwrapError('wrapped key blob is missing its Argon2id parameters')
  }

  const cost = argon2 as Record<string, unknown>
  const params = {
    memoryKiB: cost.memoryKiB,
    iterations: cost.iterations,
    parallelism: cost.parallelism,
    salt: decodeField(cost.salt, 'salt'),
  } as Argon2idParams

  try {
    assertArgon2idParams(params, 'unwrapRootKey')
  } catch (err) {
    throw new KeyUnwrapError('wrapped key blob has invalid Argon2id parameters', { cause: err })
  }

  return { params, iv: decodeField(record.iv, 'iv'), ct: decodeField(record.ct, 'ct') }
}

function decodeField(value: unknown, field: string): Uint8Array<ArrayBuffer> {
  if (typeof value !== 'string') {
    throw new KeyUnwrapError(`wrapped key blob is missing a base64 ${field}`)
  }
  try {
    return base64ToBytes(value)
  } catch (err) {
    throw new KeyUnwrapError(`wrapped key blob has a malformed ${field}`, { cause: err })
  }
}
