import { RECOVERY_KIT_FORMAT_VERSION, ROOT_KEY_BYTES } from '../constants'
import {
  assertByteLength,
  base64ToBytes,
  bytesToBase64,
} from '../encoding'
import { RecoveryKitFormatError } from '../errors'

// The recovery kit carries the root key in the clear. It is the escape hatch for a forgotten
// passphrase, which means it is also a complete bypass of it — restoring with a kit never asks for
// a passphrase at all. Anyone holding this file can read the backup.
//
// It stays plain, indented JSON on purpose: someone finding it years from now, on a machine with no
// Cardinal software, should be able to open it in any text editor and understand what they have.

export type RecoveryKitMeta = {
  backupId: string,
  backupName: string,
  createdAt: string,
}

const META_FIELDS = [
  'backupId',
  'backupName',
  'createdAt',
] as const

const WHAT_IS_THIS = 'This file is the master encryption key for a Cardinal Secure Backup. '
  + 'Anyone who has this file can decrypt that backup without knowing your passphrase, and if you '
  + 'lose both this file and your passphrase the backup can never be recovered by anyone, including '
  + 'Cardinal. Store it somewhere private and durable. '
  + 'https://help.cardinalapps.io/guides/cardinal-media-server/secure-backups'

export function createRecoveryKit(rootKey: Uint8Array, meta: RecoveryKitMeta): Uint8Array {
  assertByteLength(rootKey, ROOT_KEY_BYTES, 'createRecoveryKit: rootKey')
  for (const field of META_FIELDS) {
    if (typeof meta?.[field] !== 'string' || meta[field].length === 0) {
      throw new RangeError(`createRecoveryKit: meta.${field} must be a non-empty string`)
    }
  }

  const kit = {
    v: RECOVERY_KIT_FORMAT_VERSION,
    whatIsThis: WHAT_IS_THIS,
    backupId: meta.backupId,
    backupName: meta.backupName,
    createdAt: meta.createdAt,
    rootKey: bytesToBase64(rootKey),
  }

  return new TextEncoder().encode(`${JSON.stringify(kit, null, 2)}\n`)
}

export function parseRecoveryKit(bytes: Uint8Array): { rootKey: Uint8Array, meta: RecoveryKitMeta } {
  if (!(bytes instanceof Uint8Array)) throw new RecoveryKitFormatError('recovery kit must be bytes')

  let raw: unknown
  try {
    raw = JSON.parse(new TextDecoder().decode(bytes))
  } catch (err) {
    throw new RecoveryKitFormatError('recovery kit is not valid JSON', { cause: err })
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    throw new RecoveryKitFormatError('recovery kit is not a JSON object')
  }

  const record = raw as Record<string, unknown>
  if (record.v !== RECOVERY_KIT_FORMAT_VERSION) {
    throw new RecoveryKitFormatError(`recovery kit has unsupported format version ${JSON.stringify(record.v)}`)
  }

  const meta = {} as Record<string, string>
  for (const field of META_FIELDS) {
    if (typeof record[field] !== 'string' || record[field].length === 0) {
      throw new RecoveryKitFormatError(`recovery kit is missing ${field}`)
    }
    meta[field] = record[field]
  }

  if (typeof record.rootKey !== 'string') {
    throw new RecoveryKitFormatError('recovery kit is missing its root key')
  }

  let rootKey: Uint8Array
  try {
    rootKey = base64ToBytes(record.rootKey)
    assertByteLength(rootKey, ROOT_KEY_BYTES, 'recovery kit root key')
  } catch (err) {
    throw new RecoveryKitFormatError('recovery kit root key is not 32 base64-encoded bytes', { cause: err })
  }

  return { rootKey, meta: meta as unknown as RecoveryKitMeta }
}
