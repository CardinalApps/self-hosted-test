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
    expect(getCloudServiceURL('prod', CloudService.BACKUPS)).toBe('https://backups.cardinalcloud.io')
    expect(getCloudServiceURL('production', CloudService.BACKUPS)).toBe('https://backups.cardinalcloud.io')
  })
})

describe('BACKUPS_GATEWAY_HOSTNAME', () => {
  test('is exported and non-empty', () => {
    expect(typeof BACKUPS_GATEWAY_HOSTNAME).toBe('string')
    expect(BACKUPS_GATEWAY_HOSTNAME.length).toBeGreaterThan(0)
  })
})
