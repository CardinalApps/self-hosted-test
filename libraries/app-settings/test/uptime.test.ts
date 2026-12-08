import {
  test,
  expect,
  describe,
} from '@jest/globals'

import { getSetting, getDefaultSettings } from '../src'
import { UPTIME_INTERVAL_OPTIONS, uptimeIntervalSeconds } from '../src/admin/uptime_ping_interval'

describe('Uptime settings', () => {
  test('the service ships off', () => {
    const field = getSetting('enable_uptime')?.('admin', 'en')

    expect(field?.slug).toEqual('enable_uptime')
    expect(field?.type).toEqual('toggle')
    expect(field?.storage).toEqual('media_server')
    expect(field?.defaultValue).toEqual(false)
    expect(field?.label).toBeTruthy()
    expect(field?.description).toBeTruthy()
  })

  test('the recovery email ships on', () => {
    const field = getSetting('uptime_recovery_email')?.('admin', 'en')

    expect(field?.slug).toEqual('uptime_recovery_email')
    expect(field?.type).toEqual('toggle')
    expect(field?.storage).toEqual('media_server')
    expect(field?.defaultValue).toEqual(true)
    expect(field?.label).toBeTruthy()
    expect(field?.description).toBeTruthy()
  })

  test.each([
    ['uptime_ping_interval', '1m'],
    ['uptime_grace_period', '5m'],
  ])('%s is a select defaulting to %s', (slug, defaultValue) => {
    const field = getSetting(slug)?.('admin', 'en')

    expect(field?.slug).toEqual(slug)
    expect(field?.type).toEqual('select')
    expect(field?.storage).toEqual('media_server')
    expect(field?.defaultValue).toEqual(defaultValue)
    expect(field?.label).toBeTruthy()
    expect(field?.description).toBeTruthy()
  })

  test('both durations offer the same choices', () => {
    const interval = getSetting('uptime_ping_interval')?.('admin', 'en')
    const grace = getSetting('uptime_grace_period')?.('admin', 'en')

    expect(interval?.options).toEqual(UPTIME_INTERVAL_OPTIONS)
    expect(grace?.options).toEqual(UPTIME_INTERVAL_OPTIONS)
    expect(UPTIME_INTERVAL_OPTIONS.map((option) => option.value))
      .toEqual(['1m', '2m', '5m', '10m', '15m', '30m', '1h'])
  })

  test.each([
    ['1m', 60],
    ['2m', 120],
    ['5m', 300],
    ['10m', 600],
    ['15m', 900],
    ['30m', 1800],
    ['1h', 3600],
  ])('%s is %i seconds', (value, seconds) => {
    expect(uptimeIntervalSeconds(value)).toEqual(seconds)
  })

  test('an unrecognised duration falls back to one minute', () => {
    expect(uptimeIntervalSeconds('7y')).toEqual(60)
    expect(uptimeIntervalSeconds(null)).toEqual(60)
  })

  test('every Uptime setting is a server default for the admin app', () => {
    const defaults = getDefaultSettings('admin', 'en', 'media_server')

    expect(defaults?.enable_uptime).toEqual(false)
    expect(defaults?.uptime_ping_interval).toEqual('1m')
    expect(defaults?.uptime_grace_period).toEqual('5m')
    expect(defaults?.uptime_recovery_email).toEqual(true)
  })
})
