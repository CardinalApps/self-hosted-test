import {
  describe,
  test,
  expect,
} from '@jest/globals'

import { SUBSCRIPTIONS, SubscriptionTierSlug, getSubscription } from '../src/subscriptions'

const tierSlugs = Object.values(SubscriptionTierSlug)

describe('backup_quota_bytes', () => {
  test.each(tierSlugs)('%s has a non-negative integer quota', (slug) => {
    const quota = SUBSCRIPTIONS[slug].provides.backup_quota_bytes

    expect(Number.isInteger(quota)).toBe(true)
    expect(quota).toBeGreaterThanOrEqual(0)
  })

  test('the unpaid tiers are excluded from backups entirely', () => {
    expect(SUBSCRIPTIONS.free.provides.backup_quota_bytes).toBe(0)
    expect(SUBSCRIPTIONS.early_adopter.provides.backup_quota_bytes).toBe(0)
  })

  test('the paid tiers ladder upwards', () => {
    const starter = SUBSCRIPTIONS.starter.provides.backup_quota_bytes
    const pro = SUBSCRIPTIONS.pro.provides.backup_quota_bytes
    const ultimate = SUBSCRIPTIONS.ultimate.provides.backup_quota_bytes

    expect(starter).toBe(100_000_000_000)
    expect(pro).toBe(500_000_000_000)
    expect(ultimate).toBe(1_000_000_000_000)
    expect(starter).toBeLessThan(pro)
    expect(pro).toBeLessThan(ultimate)
  })
})

describe('backup_coverage_accrual_multiplier', () => {
  test.each(tierSlugs)('%s multiplies accrual by at least 1', (slug) => {
    expect(SUBSCRIPTIONS[slug].provides.backup_coverage_accrual_multiplier).toBeGreaterThanOrEqual(1)
  })

  test('only ultimate accrues faster than the base rate', () => {
    expect(SUBSCRIPTIONS.ultimate.provides.backup_coverage_accrual_multiplier).toBe(1.2)

    for (const slug of tierSlugs.filter((tier) => tier !== SubscriptionTierSlug.ULTIMATE)) {
      expect(SUBSCRIPTIONS[slug].provides.backup_coverage_accrual_multiplier).toBe(1.0)
    }
  })
})

test('getSubscription still resolves tiers and rejects unknown slugs', () => {
  expect(getSubscription('pro')?.provides.backup_quota_bytes).toBe(500_000_000_000)
  expect(getSubscription('nope' as `${SubscriptionTierSlug}`)).toBeNull()
})

describe('uptime', () => {
  test.each(tierSlugs)('%s declares a boolean', (slug) => {
    expect(typeof SUBSCRIPTIONS[slug].provides.uptime).toBe('boolean')
  })

  // Uptime is included on every tier, the free one too, so the registry says so for each.
  test.each(tierSlugs)('%s provides it', (slug) => {
    expect(SUBSCRIPTIONS[slug].provides.uptime).toBe(true)
  })

  test('getSubscription carries it through', () => {
    expect(getSubscription('free')?.provides.uptime).toBe(true)
    expect(getSubscription('pro')?.provides.uptime).toBe(true)
  })
})
