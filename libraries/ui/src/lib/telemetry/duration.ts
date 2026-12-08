/**
 * @file Session length is reported as a band rather than a number so that no
 * two events can be correlated by their timing.
 */

export enum SessionDurationBucket {
  UNDER_1M = '<1m',
  ONE_TO_5M = '1-5m',
  FIVE_TO_15M = '5-15m',
  FIFTEEN_TO_60M = '15-60m',
  OVER_60M = '60m+',
}

const MINUTE = 60_000

const BANDS: [number, SessionDurationBucket][] = [
  [MINUTE, SessionDurationBucket.UNDER_1M],
  [5 * MINUTE, SessionDurationBucket.ONE_TO_5M],
  [15 * MINUTE, SessionDurationBucket.FIVE_TO_15M],
  [60 * MINUTE, SessionDurationBucket.FIFTEEN_TO_60M],
]

export const sessionDurationBucket = (ms: number): SessionDurationBucket => {
  if (Number.isNaN(ms) || ms < 0) {
    return SessionDurationBucket.UNDER_1M
  }

  for (const [ceiling, bucket] of BANDS) {
    if (ms < ceiling) {
      return bucket
    }
  }

  return SessionDurationBucket.OVER_60M
}
