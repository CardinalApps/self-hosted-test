import {
  test,
  expect,
  describe,
} from '@jest/globals'

import {
  MANIFEST_EXTENSION,
  MANIFEST_FORMAT_VERSION,
  BLOBS_PREFIX,
  MANIFESTS_PREFIX,
  KEYS_PREFIX,
  blobPath,
  manifestPath,
  keyPath,
} from '../src'

const CONTENT_ID = '64aeebdba8e6193f956add8e26ef6169f0d5019da8bff126ac60e54d28095b17'

describe('storage layout constants', () => {
  test('prefixes and extension match the storage design', () => {
    expect(BLOBS_PREFIX).toBe('blobs')
    expect(MANIFESTS_PREFIX).toBe('manifests')
    expect(KEYS_PREFIX).toBe('keys')
    expect(MANIFEST_EXTENSION).toBe('.jsonl.zst')
    expect(MANIFEST_FORMAT_VERSION).toBe(1)
  })
})

describe('blobPath', () => {
  test('emits blobs/<contentId>', () => {
    expect(blobPath(CONTENT_ID)).toBe(`blobs/${CONTENT_ID}`)
  })

  test('rejects ids that could escape the prefix', () => {
    expect(() => blobPath('')).toThrow(RangeError)
    expect(() => blobPath('../keys/abc')).toThrow(RangeError)
    expect(() => blobPath('a/b')).toThrow(RangeError)
    expect(() => blobPath('a\\b')).toThrow(RangeError)
  })
})

describe('manifestPath', () => {
  test('emits manifests/<backupId>/<ISO-ts>.jsonl.zst from a Date', () => {
    const ts = new Date('2026-08-23T17:04:05.678Z')
    expect(manifestPath('bk_123', ts)).toBe('manifests/bk_123/2026-08-23T17:04:05.678Z.jsonl.zst')
  })

  test('accepts an already-formatted ISO string', () => {
    expect(manifestPath('bk_123', '2026-08-23T17:04:05.678Z'))
      .toBe('manifests/bk_123/2026-08-23T17:04:05.678Z.jsonl.zst')
  })

  test('rejects invalid backup ids and timestamps', () => {
    expect(() => manifestPath('bk/123', new Date())).toThrow(RangeError)
    expect(() => manifestPath('', new Date())).toThrow(RangeError)
    expect(() => manifestPath('bk_123', new Date(NaN))).toThrow(RangeError)
    expect(() => manifestPath('bk_123', 'not-a-timestamp')).toThrow(RangeError)
  })
})

describe('keyPath', () => {
  test('emits keys/<backupId>', () => {
    expect(keyPath('bk_123')).toBe('keys/bk_123')
  })

  test('rejects ids that could escape the prefix', () => {
    expect(() => keyPath('..')).toThrow(RangeError)
    expect(() => keyPath('a/b')).toThrow(RangeError)
  })
})
