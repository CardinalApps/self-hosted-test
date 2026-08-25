import { describe, expect, it } from 'vitest'

import { formatBytes, formatWithCommas } from './number'

describe('formatBytes', () => {
  it('reports nothing on disk as 0 MB', () => {
    expect(formatBytes(0)).toBe('0 MB')
    expect(formatBytes(undefined as unknown as number)).toBe('0 MB')
    expect(formatBytes(null as unknown as number)).toBe('0 MB')
    expect(formatBytes(-1)).toBe('0 MB')
  })

  it('rounds bytes to whole units', () => {
    expect(formatBytes(1)).toBe('1 B')
    expect(formatBytes(999)).toBe('999 B')
  })

  it('steps up a unit every 1024', () => {
    expect(formatBytes(1024)).toBe('1.0 KB')
    expect(formatBytes(1024 ** 2)).toBe('1.0 MB')
    expect(formatBytes(1024 ** 3)).toBe('1.0 GB')
    expect(formatBytes(1024 ** 4)).toBe('1.0 TB')
  })

  it('keeps one decimal below 100 and drops it above', () => {
    expect(formatBytes(1536)).toBe('1.5 KB')
    expect(formatBytes(1024 * 99.5)).toBe('99.5 KB')
    expect(formatBytes(1024 * 100)).toBe('100 KB')
    expect(formatBytes(1024 * 512)).toBe('512 KB')
  })

  it('caps at terabytes rather than inventing a bigger unit', () => {
    expect(formatBytes(1024 ** 5)).toBe('1024 TB')
  })
})

describe('formatWithCommas', () => {
  it('groups the integer part in threes', () => {
    expect(formatWithCommas(0)).toBe('0')
    expect(formatWithCommas(999)).toBe('999')
    expect(formatWithCommas(1000)).toBe('1,000')
    expect(formatWithCommas(1234567)).toBe('1,234,567')
  })

  it('leaves the decimal part alone', () => {
    expect(formatWithCommas('1234.5678')).toBe('1,234.5678')
  })

  it('returns an empty string for nothing', () => {
    expect(formatWithCommas(undefined)).toBe('')
    expect(formatWithCommas(null)).toBe('')
  })
})
