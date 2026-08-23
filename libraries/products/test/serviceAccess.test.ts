import {
  describe,
  test,
  expect,
} from '@jest/globals'

import {
  getServiceAccessFeature,
  isServiceAccessFeature,
  hasBackupQuota,
  hasRelayQuota,
  hasServerSlots,
  isEffectivelyAccessible,
} from '../src/serviceAccess'

describe('cloud_backups feature', () => {
  test('is registered, gated, and named for the product', () => {
    const feature = getServiceAccessFeature('cloud_backups')

    expect(feature).toBeDefined()
    expect(feature?.defaultMode).toBe('gated')
    expect(feature?.name).toBe('Secure Backups')
  })

  test('is a known slug', () => {
    expect(isServiceAccessFeature('cloud_backups')).toBe(true)
  })
})

describe('hasBackupQuota', () => {
  test('is true only for cloud_backups', () => {
    expect(hasBackupQuota('cloud_backups')).toBe(true)
    expect(hasBackupQuota('remote_access_direct')).toBe(false)
    expect(hasBackupQuota('remote_access_relay')).toBe(false)
    expect(hasBackupQuota('popularity_data_pool')).toBe(false)
    expect(hasBackupQuota('not_a_feature')).toBe(false)
  })

  test('does not disturb the relay-quota or server-slot overrides', () => {
    expect(hasRelayQuota('cloud_backups')).toBe(false)
    expect(hasServerSlots('cloud_backups')).toBe(false)
    expect(hasRelayQuota('remote_access_relay')).toBe(true)
    expect(hasServerSlots('remote_access_direct')).toBe(true)
  })
})

describe('isEffectivelyAccessible', () => {
  test('open mode lets every grant through', () => {
    expect(isEffectivelyAccessible('open', 'none')).toBe(true)
    expect(isEffectivelyAccessible('open', 'denied')).toBe(true)
  })

  test('gated mode admits approved grants only', () => {
    expect(isEffectivelyAccessible('gated', 'approved')).toBe(true)
    expect(isEffectivelyAccessible('gated', 'pending')).toBe(false)
    expect(isEffectivelyAccessible('gated', 'retracted')).toBe(false)
    expect(isEffectivelyAccessible('gated', 'denied')).toBe(false)
    expect(isEffectivelyAccessible('gated', 'none')).toBe(false)
  })
})
