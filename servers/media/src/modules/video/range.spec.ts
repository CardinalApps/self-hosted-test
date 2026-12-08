import { describe, test, expect } from '@jest/globals'

import { parseRange, rangeLength } from './range'

describe('parseRange', () => {
  test('ignores an absent or non-byte range header', () => {
    expect(parseRange(undefined, 1000)).toBeNull()
    expect(parseRange(null, 1000)).toBeNull()
    expect(parseRange('', 1000)).toBeNull()
    expect(parseRange('items=0-10', 1000)).toBeNull()
    expect(parseRange('bytes=abc', 1000)).toBeNull()
    expect(parseRange('bytes=-', 1000)).toBeNull()
  })

  test('ignores multi-range requests rather than answering one of them', () => {
    expect(parseRange('bytes=0-99,200-299', 1000)).toBeNull()
  })

  test('parses a closed range', () => {
    expect(parseRange('bytes=0-1023', 4096)).toEqual({ start: 0, end: 1023 })
    expect(parseRange('bytes=100-199', 4096)).toEqual({ start: 100, end: 199 })
  })

  test('parses an open-ended range', () => {
    expect(parseRange('bytes=500-', 4096)).toEqual({ start: 500, end: 4095 })
  })

  test('parses a suffix range, which is how players find a trailing moov', () => {
    expect(parseRange('bytes=-1024', 4096)).toEqual({ start: 3072, end: 4095 })
  })

  test('clamps a suffix range longer than the file to the whole file', () => {
    expect(parseRange('bytes=-99999', 4096)).toEqual({ start: 0, end: 4095 })
  })

  test('clamps an end past the last byte', () => {
    expect(parseRange('bytes=0-99999', 4096)).toEqual({ start: 0, end: 4095 })
  })

  test('reports a start at or past the end of the file as unsatisfiable', () => {
    expect(parseRange('bytes=4096-', 4096)).toBe('unsatisfiable')
    expect(parseRange('bytes=5000-6000', 4096)).toBe('unsatisfiable')
  })

  test('reports an inverted range as unsatisfiable', () => {
    expect(parseRange('bytes=200-100', 4096)).toBe('unsatisfiable')
  })

  test('reports a zero-length suffix as unsatisfiable', () => {
    expect(parseRange('bytes=-0', 4096)).toBe('unsatisfiable')
  })

  test('reports any range against an empty file as unsatisfiable', () => {
    expect(parseRange('bytes=0-', 0)).toBe('unsatisfiable')
    expect(parseRange('bytes=-10', 0)).toBe('unsatisfiable')
  })

  test('tolerates the whitespace and casing real clients send', () => {
    expect(parseRange('BYTES = 0-10', 4096)).toEqual({ start: 0, end: 10 })
    expect(parseRange('bytes= 0-10 ', 4096)).toEqual({ start: 0, end: 10 })
  })

  test('the last byte of a file is a satisfiable one-byte range', () => {
    expect(parseRange('bytes=4095-4095', 4096)).toEqual({ start: 4095, end: 4095 })
  })
})

describe('rangeLength', () => {
  test('counts both ends of the range', () => {
    expect(rangeLength({ start: 0, end: 0 })).toBe(1)
    expect(rangeLength({ start: 0, end: 1023 })).toBe(1024)
    expect(rangeLength({ start: 100, end: 199 })).toBe(100)
  })
})
