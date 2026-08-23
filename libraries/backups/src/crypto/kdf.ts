import { argon2id } from 'hash-wasm'

import {
  ARGON2ID_SALT_BYTES,
  DEFAULT_ARGON2ID_PARAMS,
  KEK_BYTES,
} from '../constants'
import { toFreshBuffer } from '../encoding'
import type { Argon2idCost } from '../types'

// Argon2id is the one primitive WebCrypto does not provide, so it comes from hash-wasm's WASM
// build. Using the same WASM in Node and in the browser also removes any chance of the two
// disagreeing about a key the user cannot re-derive.

export type Argon2idParams = Argon2idCost & {
  salt: Uint8Array,
}

export function generateArgon2idSalt(): Uint8Array<ArrayBuffer> {
  return crypto.getRandomValues(new Uint8Array(ARGON2ID_SALT_BYTES))
}

export function defaultArgon2idParams(): Argon2idParams {
  return { ...DEFAULT_ARGON2ID_PARAMS, salt: generateArgon2idSalt() }
}

// The passphrase is normalized to NFC first: the same characters typed on macOS and on Windows can
// arrive in different Unicode forms, and deriving from the raw code points would lock a user out of
// their own backup depending on which machine they typed it on.
export async function deriveKek(passphrase: string, params: Argon2idParams): Promise<Uint8Array> {
  if (typeof passphrase !== 'string' || passphrase.length === 0) {
    throw new RangeError('deriveKek: passphrase must be a non-empty string')
  }
  assertArgon2idParams(params, 'deriveKek')

  return argon2id({
    password: new TextEncoder().encode(passphrase.normalize('NFC')),
    salt: toFreshBuffer(params.salt),
    iterations: params.iterations,
    parallelism: params.parallelism,
    memorySize: params.memoryKiB,
    hashLength: KEK_BYTES,
    outputType: 'binary',
  })
}

export function assertArgon2idParams(params: Argon2idParams, label: string): void {
  if (typeof params !== 'object' || params === null) {
    throw new RangeError(`${label}: Argon2id parameters are missing`)
  }
  assertPositiveInteger(params.iterations, `${label}: iterations`)
  assertPositiveInteger(params.parallelism, `${label}: parallelism`)
  assertPositiveInteger(params.memoryKiB, `${label}: memoryKiB`)

  // Argon2 needs at least 8 KiB per lane; below that the algorithm itself refuses to run.
  if (params.memoryKiB < params.parallelism * 8) {
    throw new RangeError(`${label}: memoryKiB must be at least 8 KiB per lane`)
  }
  if (!(params.salt instanceof Uint8Array) || params.salt.length < ARGON2ID_SALT_BYTES) {
    throw new RangeError(`${label}: salt must be at least ${ARGON2ID_SALT_BYTES} bytes`)
  }
}

function assertPositiveInteger(value: number, label: string): void {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1) {
    throw new RangeError(`${label} must be a positive integer (got ${JSON.stringify(value)})`)
  }
}
