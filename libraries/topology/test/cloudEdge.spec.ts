import {
  test,
  expect,
  describe,
} from '@jest/globals'

import { BACKUPS_GATEWAY_HOSTNAME, CloudService, getCloudServiceURL } from '../src/cloudEdge'

describe('getCloudServiceURL()', () => {
  test('resolves the Secure Backups control plane in dev', () => {
    expect(getCloudServiceURL('dev', CloudService.BACKUPS)).toBe('http://localhost:4046')
    expect(getCloudServiceURL('development', CloudService.BACKUPS)).toBe('http://localhost:4046')
  })

  test('resolves the Secure Backups control plane in prod', () => {
    expect(getCloudServiceURL('prod', CloudService.BACKUPS)).toBe('https://backups-api.cardinalapps.cloud')
    expect(getCloudServiceURL('production', CloudService.BACKUPS)).toBe('https://backups-api.cardinalapps.cloud')
  })

  test('resolves the IDP and the account portal on the cloud zone', () => {
    expect(getCloudServiceURL('prod', CloudService.AUTH)).toBe('https://auth-api.cardinalapps.cloud')
    expect(getCloudServiceURL('production', CloudService.ACCOUNT)).toBe('https://account.cardinalapps.cloud')
  })

  test('resolves the remaining edge APIs on the cloud zone, and leaves Remote Access on its own', () => {
    expect(getCloudServiceURL('prod', CloudService.INTAKE)).toBe('https://intake-api.cardinalapps.cloud')
    expect(getCloudServiceURL('prod', CloudService.POPULARITY)).toBe('https://popularity-api.cardinalapps.cloud')
    expect(getCloudServiceURL('prod', CloudService.REMOTE_ACCESS)).toBe('https://api.cardinalapps.host')
  })

  // Not the intake-served Uptime that fetchUptimeAPI reaches: this is the uptime server behind the status page
  test('resolves the uptime server on the cloud zone, and on its dev port', () => {
    expect(getCloudServiceURL('prod', CloudService.UPTIME)).toBe('https://uptime-api.cardinalapps.cloud')
    expect(getCloudServiceURL('dev', CloudService.UPTIME)).toBe('http://localhost:4055')
  })

  test('leaves the dev addresses on localhost', () => {
    expect(getCloudServiceURL('dev', CloudService.AUTH)).toBe('http://localhost:4013')
    expect(getCloudServiceURL('development', CloudService.ACCOUNT)).toBe('http://localhost:3077')
  })
})

describe('BACKUPS_GATEWAY_HOSTNAME', () => {
  test('is exported and non-empty', () => {
    expect(typeof BACKUPS_GATEWAY_HOSTNAME).toBe('string')
    expect(BACKUPS_GATEWAY_HOSTNAME.length).toBeGreaterThan(0)
  })
})
