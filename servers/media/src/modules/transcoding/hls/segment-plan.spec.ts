import { describe, test, expect } from '@jest/globals'

import { fixedPlan, keyframePlan, segmentAt } from './segment-plan'

describe('fixedPlan', () => {
  test('cuts the timeline into whole target-length segments and a shorter last one', () => {
    const plan = fixedPlan(20)

    expect(plan.starts).toEqual([0, 6, 12, 18])
    expect(plan.durations).toEqual([6, 6, 6, 2])
    expect(plan.targetDuration).toBe(6)
  })

  test('folds a last segment under a second into the one before it', () => {
    const plan = fixedPlan(18.4)

    expect(plan.starts).toEqual([0, 6, 12])
    expect(plan.durations[2]).toBeCloseTo(6.4)
  })
})

describe('keyframePlan', () => {
  test('starts each segment on the first keyframe at least the target after the last start', () => {
    const plan = keyframePlan([0, 2.002, 4.004, 6.006, 8.008, 10.01, 12.012, 14.014], 15)

    expect(plan.starts).toEqual([0, 6.006, 12.012])
    expect(plan.durations.map((duration) => Number(duration.toFixed(3)))).toEqual([6.006, 6.006, 2.988])
  })

  test('takes a long gap between keyframes as one long segment', () => {
    const plan = keyframePlan([0, 1.293, 11.72, 21.813], 30)

    expect(plan.starts).toEqual([0, 11.72, 21.813])
    expect(plan.targetDuration).toBe(12)
  })

  test('never starts a segment on a keyframe with another one right behind it', () => {
    const plan = keyframePlan([0, 6.0, 6.042, 12.5], 20)

    expect(plan.starts).toEqual([0, 6.042, 12.5])
  })

  test('rounds EXTINF values for the target duration, as RFC 8216 does', () => {
    expect(keyframePlan([0, 6.4, 12.8], 19.2).targetDuration).toBe(6)
    expect(keyframePlan([0, 6.6, 13.2], 19.8).targetDuration).toBe(7)
  })
})

describe('segmentAt', () => {
  const plan = keyframePlan([0, 6.006, 12.012, 18.018], 24)

  test('finds the segment that holds a moment', () => {
    expect(segmentAt(plan, 0)).toBe(0)
    expect(segmentAt(plan, 6.005)).toBe(1)
    expect(segmentAt(plan, 6.1)).toBe(1)
    expect(segmentAt(plan, 23)).toBe(3)
    expect(segmentAt(plan, 1000)).toBe(3)
  })
})
