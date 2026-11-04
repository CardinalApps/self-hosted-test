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

  test('takes a long gap between keyframes as one long segment, as short as the keyframes allow', () => {
    const plan = keyframePlan([0, 1.293, 11.72, 21.813], 30)

    expect(plan.starts).toEqual([0, 1.293, 11.72, 21.813])
    expect(plan.targetDuration).toBe(10)
  })

  test('ends a segment early rather than let it reach ten seconds', () => {
    expect(keyframePlan([0, 2, 4, 9, 12.5, 14, 17], 30).starts).toEqual([0, 9, 17])

    // Only the gap from 10 to 21 can't be cut
    const plan = keyframePlan([0, 2, 4, 6, 8, 10, 21, 23], 30)
    expect(plan.starts).toContain(10)
    expect(plan.starts).toContain(21)
    expect(plan.durations.filter((duration) => duration >= 10)).toEqual([11])
  })

  test('splits the end of the file too, where its keyframes allow', () => {
    expect(keyframePlan([0, 6, 9, 13], 22).starts).toEqual([0, 6, 13])
  })

  test('keeps segments under a byte limit, from where the keyframes sit in the file', () => {
    // A keyframe every second, 10 MB of video a second
    const keyframes = Array.from({ length: 30 }, (_, second) => second)
    const positions = keyframes.map((second) => second * 10_000_000)
    const plan = keyframePlan(keyframes, 30, { positions, fileSize: 300_000_000, maxBytes: 25_000_000 })

    expect(Math.max(...plan.durations)).toBe(2)
    expect(Math.max(...(plan.segmentBytes ?? []))).toBeLessThanOrEqual(25_000_000)
  })

  test('estimates each segment\'s video bytes, less the audio around it, the last one to the end of the file', () => {
    // 1000 bytes a second of which 500 are audio (4000 bits per second)
    const plan = keyframePlan([0, 6, 12], 18, { positions: [100, 6100, 12100], fileSize: 18100, otherBitrate: 4000 })

    expect(plan.segmentBytes).toEqual([3000, 3000, 3000])
  })

  test('never makes a segment longer to make another one smaller when neither can fit', () => {
    // Keyframes 10.4 s apart with one in between; every GOP is far over the limit
    const keyframes = [0, 5.7, 16.1, 26.5, 36.9]
    const positions = keyframes.map((time) => time * 9_000_000)
    const plan = keyframePlan(keyframes, 47.3, { positions, fileSize: 47.3 * 9_000_000, maxBytes: 20_000_000 })

    expect(Math.max(...plan.durations)).toBeCloseTo(10.4)
  })

  test('says nothing of sizes without positions', () => {
    expect(keyframePlan([0, 6, 12], 18).segmentBytes).toBeUndefined()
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
