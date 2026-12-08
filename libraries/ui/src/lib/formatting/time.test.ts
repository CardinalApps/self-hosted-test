import { describe, expect, it } from 'vitest'

import { formatShortDate } from './time'

describe('formatShortDate', () => {
  it('renders the day without a time of day', () => {
    expect(formatShortDate('2026-08-23T23:45:00.000Z', 'en-US')).toBe('Aug 23, 2026')
  })

  it('accepts a date-only string', () => {
    expect(formatShortDate('2024-01-05', 'en-US')).toBe('Jan 5, 2024')
  })

  it('returns an empty string for missing values', () => {
    expect(formatShortDate(null)).toBe('')
    expect(formatShortDate(undefined)).toBe('')
    expect(formatShortDate('')).toBe('')
  })

  it('returns an empty string rather than "Invalid Date"', () => {
    expect(formatShortDate('not a date')).toBe('')
  })
})
