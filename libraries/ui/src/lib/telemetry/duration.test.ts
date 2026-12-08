import { describe, it, expect } from 'vitest'

import { sessionDurationBucket, SessionDurationBucket } from './duration'

const MINUTE = 60_000

describe('sessionDurationBucket', () => {
  it('buckets a duration inside each band', () => {
    expect(sessionDurationBucket(0)).toBe(SessionDurationBucket.UNDER_1M)
    expect(sessionDurationBucket(30 * 1000)).toBe(SessionDurationBucket.UNDER_1M)
    expect(sessionDurationBucket(3 * MINUTE)).toBe(SessionDurationBucket.ONE_TO_5M)
    expect(sessionDurationBucket(10 * MINUTE)).toBe(SessionDurationBucket.FIVE_TO_15M)
    expect(sessionDurationBucket(40 * MINUTE)).toBe(SessionDurationBucket.FIFTEEN_TO_60M)
    expect(sessionDurationBucket(3 * 60 * MINUTE)).toBe(SessionDurationBucket.OVER_60M)
  })

  it('puts each boundary in the upper band', () => {
    expect(sessionDurationBucket(MINUTE - 1)).toBe(SessionDurationBucket.UNDER_1M)
    expect(sessionDurationBucket(MINUTE)).toBe(SessionDurationBucket.ONE_TO_5M)

    expect(sessionDurationBucket(5 * MINUTE - 1)).toBe(SessionDurationBucket.ONE_TO_5M)
    expect(sessionDurationBucket(5 * MINUTE)).toBe(SessionDurationBucket.FIVE_TO_15M)

    expect(sessionDurationBucket(15 * MINUTE - 1)).toBe(SessionDurationBucket.FIVE_TO_15M)
    expect(sessionDurationBucket(15 * MINUTE)).toBe(SessionDurationBucket.FIFTEEN_TO_60M)

    expect(sessionDurationBucket(60 * MINUTE - 1)).toBe(SessionDurationBucket.FIFTEEN_TO_60M)
    expect(sessionDurationBucket(60 * MINUTE)).toBe(SessionDurationBucket.OVER_60M)
  })

  it('clamps a nonsensical duration to the lowest bucket', () => {
    expect(sessionDurationBucket(-1)).toBe(SessionDurationBucket.UNDER_1M)
    expect(sessionDurationBucket(NaN)).toBe(SessionDurationBucket.UNDER_1M)
    expect(sessionDurationBucket(Infinity)).toBe(SessionDurationBucket.OVER_60M)
  })

  it('only ever returns one of the five bucket labels', () => {
    const labels = Object.values(SessionDurationBucket)
    expect(labels).toEqual(['<1m', '1-5m', '5-15m', '15-60m', '60m+'])

    for (const ms of [-5, 0, 1, 59_999, 60_000, 12_345_678, NaN]) {
      expect(labels).toContain(sessionDurationBucket(ms))
    }
  })
})
