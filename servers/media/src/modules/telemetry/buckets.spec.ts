import { bucketCount, bucketDuration, utcDay } from './buckets'
import { CountBucket, DurationBucket } from './types'

describe('telemetry buckets', () => {
  it('buckets user counts into a fixed set', () => {
    expect(bucketCount(0)).toBe(CountBucket.ZERO)
    expect(bucketCount(1)).toBe(CountBucket.ONE)
    expect(bucketCount(2)).toBe(CountBucket.TWO_TO_FIVE)
    expect(bucketCount(5)).toBe(CountBucket.TWO_TO_FIVE)
    expect(bucketCount(6)).toBe(CountBucket.SIX_TO_TWENTY)
    expect(bucketCount(20)).toBe(CountBucket.SIX_TO_TWENTY)
    expect(bucketCount(21)).toBe(CountBucket.TWENTY_ONE_PLUS)
    expect(bucketCount(1_000_000)).toBe(CountBucket.TWENTY_ONE_PLUS)
  })

  it('buckets request durations into a fixed set', () => {
    expect(bucketDuration(0)).toBe(DurationBucket.UNDER_100MS)
    expect(bucketDuration(99)).toBe(DurationBucket.UNDER_100MS)
    expect(bucketDuration(100)).toBe(DurationBucket.UNDER_500MS)
    expect(bucketDuration(499)).toBe(DurationBucket.UNDER_500MS)
    expect(bucketDuration(500)).toBe(DurationBucket.UNDER_2S)
    expect(bucketDuration(1_999)).toBe(DurationBucket.UNDER_2S)
    expect(bucketDuration(2_000)).toBe(DurationBucket.UNDER_10S)
    expect(bucketDuration(9_999)).toBe(DurationBucket.UNDER_10S)
    expect(bucketDuration(10_000)).toBe(DurationBucket.OVER_10S)
  })

  it('formats the UTC day without a time component', () => {
    expect(utcDay(new Date('2026-08-27T23:59:59.000Z'))).toBe('2026-08-27')
    expect(utcDay(new Date('2026-08-28T00:00:00.000Z'))).toBe('2026-08-28')
  })
})
