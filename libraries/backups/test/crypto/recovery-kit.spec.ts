import {
  test,
  expect,
  describe,
} from '@jest/globals'

import {
  RECOVERY_KIT_FORMAT_VERSION,
  RecoveryKitFormatError,
  createRecoveryKit,
  generateRootKey,
  parseRecoveryKit,
} from '../../src'
import type { RecoveryKitMeta } from '../../src'

const META: RecoveryKitMeta = {
  backupId: 'bk_123',
  backupName: 'Family Photos',
  createdAt: '2026-08-23T17:04:05.678Z',
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

function decode(bytes: Uint8Array): Record<string, unknown> {
  return JSON.parse(new TextDecoder().decode(bytes)) as Record<string, unknown>
}

function encode(value: unknown): Uint8Array {
  return new TextEncoder().encode(JSON.stringify(value))
}

describe('createRecoveryKit', () => {
  test('writes versioned JSON carrying the raw root key and its metadata', () => {
    const rootKey = generateRootKey()
    const kit = decode(createRecoveryKit(rootKey, META))

    expect(kit.v).toBe(RECOVERY_KIT_FORMAT_VERSION)
    expect(kit.backupId).toBe(META.backupId)
    expect(kit.backupName).toBe(META.backupName)
    expect(kit.createdAt).toBe(META.createdAt)
    expect(typeof kit.rootKey).toBe('string')
  })

  // The kit is a file a human finds years later in a drawer, so it has to explain itself.
  test('carries a plain-language explanation', () => {
    const kit = decode(createRecoveryKit(generateRootKey(), META))
    expect(typeof kit.whatIsThis).toBe('string')
    expect((kit.whatIsThis as string).length).toBeGreaterThan(40)
    expect(kit.whatIsThis as string).toMatch(/https?:\/\//)
  })

  test('is human-readable UTF-8 text', () => {
    const text = new TextDecoder().decode(createRecoveryKit(generateRootKey(), META))
    expect(text).toContain('\n')
    expect(text.trimStart().startsWith('{')).toBe(true)
  })

  test('rejects a root key that is not 32 bytes', () => {
    expect(() => createRecoveryKit(new Uint8Array(16), META)).toThrow(RangeError)
    expect(() => createRecoveryKit(new Uint8Array(0), META)).toThrow(RangeError)
  })

  test.each([
    'backupId',
    'backupName',
    'createdAt',
  ])('rejects metadata missing %s', (field) => {
    const broken = { ...META } as Record<string, unknown>
    delete broken[field]
    expect(() => createRecoveryKit(generateRootKey(), broken as unknown as RecoveryKitMeta)).toThrow(RangeError)
  })
})

describe('parseRecoveryKit', () => {
  test('round-trips the root key and metadata', () => {
    const rootKey = generateRootKey()
    const parsed = parseRecoveryKit(createRecoveryKit(rootKey, META))

    expect(toHex(parsed.rootKey)).toBe(toHex(rootKey))
    expect(parsed.meta).toEqual(META)
  })

  test('returns a root key that is independent of the input bytes', () => {
    const rootKey = generateRootKey()
    const bytes = createRecoveryKit(rootKey, META)
    const parsed = parseRecoveryKit(bytes)
    parsed.rootKey[0] ^= 0xff

    expect(toHex(parseRecoveryKit(bytes).rootKey)).toBe(toHex(rootKey))
  })

  test.each([
    ['not JSON at all', new TextEncoder().encode('this is not a recovery kit')],
    ['empty bytes', new Uint8Array(0)],
    ['a JSON array', new TextEncoder().encode('[]')],
    ['a JSON number', new TextEncoder().encode('42')],
  ])('%s throws RecoveryKitFormatError', (_label, bytes) => {
    expect(() => parseRecoveryKit(bytes)).toThrow(RecoveryKitFormatError)
  })

  test('an unknown version throws RecoveryKitFormatError mentioning the version', () => {
    const kit = decode(createRecoveryKit(generateRootKey(), META))
    const future = encode({ ...kit, v: RECOVERY_KIT_FORMAT_VERSION + 1 })

    expect(() => parseRecoveryKit(future)).toThrow(RecoveryKitFormatError)
    expect(() => parseRecoveryKit(future)).toThrow(/version/i)
  })

  test.each([
    'rootKey',
    'backupId',
    'backupName',
    'createdAt',
  ])('a kit missing %s throws RecoveryKitFormatError', (field) => {
    const kit = decode(createRecoveryKit(generateRootKey(), META))
    delete kit[field]
    expect(() => parseRecoveryKit(encode(kit))).toThrow(RecoveryKitFormatError)
  })

  test('a root key of the wrong length throws RecoveryKitFormatError', () => {
    const kit = decode(createRecoveryKit(generateRootKey(), META))
    const short = encode({ ...kit, rootKey: btoa(String.fromCharCode(...new Uint8Array(16))) })
    expect(() => parseRecoveryKit(short)).toThrow(RecoveryKitFormatError)
  })

  test('a non-base64 root key throws RecoveryKitFormatError', () => {
    const kit = decode(createRecoveryKit(generateRootKey(), META))
    expect(() => parseRecoveryKit(encode({ ...kit, rootKey: '!!!not base64!!!' }))).toThrow(RecoveryKitFormatError)
  })

  test('a non-string metadata field throws RecoveryKitFormatError', () => {
    const kit = decode(createRecoveryKit(generateRootKey(), META))
    expect(() => parseRecoveryKit(encode({ ...kit, backupName: 42 }))).toThrow(RecoveryKitFormatError)
  })
})
