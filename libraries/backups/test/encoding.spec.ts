import {
  test,
  expect,
  describe,
} from '@jest/globals'

// Internal plumbing, deliberately not part of the package's public surface.
import {
  assertByteLength,
  base64ToBytes,
  bytesToBase64,
  bytesToHex,
  hexToBytes,
  toFreshBuffer,
} from '../src/encoding'

const RANDOM = crypto.getRandomValues(new Uint8Array(4096))

describe('hex', () => {
  test('round-trips arbitrary bytes', () => {
    expect(hexToBytes(bytesToHex(RANDOM))).toEqual(RANDOM)
  })

  test('emits lowercase, zero-padded pairs', () => {
    expect(bytesToHex(Uint8Array.from([0, 1, 15, 16, 255]))).toBe('00010f10ff')
  })

  test('accepts uppercase input', () => {
    expect(hexToBytes('0A0B')).toEqual(Uint8Array.from([10, 11]))
  })

  test('rejects odd-length and non-hex input', () => {
    expect(() => hexToBytes('abc')).toThrow(RangeError)
    expect(() => hexToBytes('zz')).toThrow(RangeError)
  })
})

describe('base64', () => {
  test('round-trips arbitrary bytes', () => {
    expect(base64ToBytes(bytesToBase64(RANDOM))).toEqual(RANDOM)
  })

  // Encoding is batched to stay under the argument limit of String.fromCharCode, so the seam
  // between batches has to be exercised.
  test('round-trips an input larger than one encoding batch', () => {
    const big = Uint8Array.from({ length: 0x8000 * 2 + 7 }, (_unused, i) => (i * 37 + 11) & 0xff)
    expect(base64ToBytes(bytesToBase64(big))).toEqual(big)
  })

  test('matches known encodings', () => {
    expect(bytesToBase64(new Uint8Array(0))).toBe('')
    expect(bytesToBase64(new TextEncoder().encode('hello'))).toBe('aGVsbG8=')
  })

  test.each([
    '!!!!',
    'abc',
    'aGVsbG8=extra',
    'aG Vs',
  ])('rejects %p as non-standard base64', (text) => {
    expect(() => base64ToBytes(text)).toThrow(RangeError)
  })
})

describe('assertByteLength', () => {
  test('accepts an exact match and rejects everything else', () => {
    expect(() => assertByteLength(new Uint8Array(32), 32, 'key')).not.toThrow()
    expect(() => assertByteLength(new Uint8Array(31), 32, 'key')).toThrow(RangeError)
    expect(() => assertByteLength(undefined as unknown as Uint8Array, 32, 'key')).toThrow(RangeError)
  })
})

describe('toFreshBuffer', () => {
  test('copies into a standalone ArrayBuffer', () => {
    const view = new Uint8Array(new ArrayBuffer(16), 4, 8)
    view.fill(7)
    const copy = toFreshBuffer(view)

    expect(copy).toEqual(view)
    expect(copy.byteOffset).toBe(0)
    expect(copy.buffer.byteLength).toBe(8)
  })
})
