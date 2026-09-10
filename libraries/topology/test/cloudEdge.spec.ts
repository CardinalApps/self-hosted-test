import {
  test,
  expect,
  describe,
} from '@jest/globals'

import { BACKUPS_GATEWAY_HOSTNAME, CloudService, getCloudServiceBrowserURL, getCloudServiceURL } from '../src/cloudEdge'

describe('getCloudServiceURL()', () => {
  test('resolves the Secure Backups control plane in dev', () => {
    expect(getCloudServiceURL('dev', CloudService.BACKUPS)).toBe('http://localhost:4046')
    expect(getCloudServiceURL('development', CloudService.BACKUPS)).toBe('http://localhost:4046')
  })

  test('resolves the Secure Backups control plane in prod', () => {
    expect(getCloudServiceURL('prod', CloudService.BACKUPS)).toBe('https://backups.cardinalcloud.io')
    expect(getCloudServiceURL('production', CloudService.BACKUPS)).toBe('https://backups.cardinalcloud.io')
  })
})

describe('getCloudServiceBrowserURL()', () => {
  test('gives browsers the cardinalapps.cloud addresses for the IDP and the account portal', () => {
    expect(getCloudServiceBrowserURL('prod', CloudService.AUTH)).toBe('https://auth-api.cardinalapps.cloud')
    expect(getCloudServiceBrowserURL('production', CloudService.ACCOUNT)).toBe('https://account.cardinalapps.cloud')
  })

  test('leaves the server addresses on the alias names', () => {
    expect(getCloudServiceURL('prod', CloudService.AUTH)).toBe('https://auth.cardinalcloud.io')
    expect(getCloudServiceURL('prod', CloudService.ACCOUNT)).toBe('https://account.cardinalapps.io')
  })

  test('falls back to the server address when a service has no browser address', () => {
    expect(getCloudServiceBrowserURL('prod', CloudService.BACKUPS)).toBe('https://backups.cardinalcloud.io')
    expect(getCloudServiceBrowserURL('dev', CloudService.AUTH)).toBe('http://localhost:4013')
  })
})

describe('BACKUPS_GATEWAY_HOSTNAME', () => {
  test('is exported and non-empty', () => {
    expect(typeof BACKUPS_GATEWAY_HOSTNAME).toBe('string')
    expect(BACKUPS_GATEWAY_HOSTNAME.length).toBeGreaterThan(0)
  })
})
