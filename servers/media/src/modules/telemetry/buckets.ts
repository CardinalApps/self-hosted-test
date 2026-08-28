import { CountBucket, DurationBucket } from './types'

/**
 * Reduces a count to a bucket. Exact counts vary per installation, which is
 * precisely what must not leave this server.
 */
export function bucketCount(count: number): CountBucket {
  if (count <= 0) return CountBucket.ZERO
  if (count === 1) return CountBucket.ONE
  if (count <= 5) return CountBucket.TWO_TO_FIVE
  if (count <= 20) return CountBucket.SIX_TO_TWENTY
  return CountBucket.TWENTY_ONE_PLUS
}

export function bucketDuration(milliseconds: number): DurationBucket {
  if (milliseconds < 100) return DurationBucket.UNDER_100MS
  if (milliseconds < 500) return DurationBucket.UNDER_500MS
  if (milliseconds < 2_000) return DurationBucket.UNDER_2S
  if (milliseconds < 10_000) return DurationBucket.UNDER_10S
  return DurationBucket.OVER_10S
}

export function utcDay(date = new Date()): string {
  return date.toISOString().slice(0, 10)
}
