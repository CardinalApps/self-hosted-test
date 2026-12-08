import {
  test,
  expect,
  describe,
  afterEach,
} from '@jest/globals'

import { BACKUPS_GATEWAY_HOSTNAME, CloudService, getCloudServiceURL, onDevPageHost } from '../src/cloudEdge'

const setPageHostname = (hostname: string | undefined) => {
  if (hostname === undefined) {
    delete (globalThis as { location?: unknown }).location
  } else {
    (globalThis as { location?: unknown }).location = { hostname }
  }
}

afterEach(() => {
  setPageHostname(undefined)
})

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

  test('leaves the dev addresses on localhost when there is no page, as on a server', () => {
    expect(getCloudServiceURL('dev', CloudService.AUTH)).toBe('http://localhost:4013')
    expect(getCloudServiceURL('development', CloudService.ACCOUNT)).toBe('http://localhost:3077')
  })

  test('reaches a dev service on the host the page was loaded from', () => {
    setPageHostname('192.168.2.236')

    expect(getCloudServiceURL('dev', CloudService.AUTH)).toBe('http://192.168.2.236:4013')
    expect(getCloudServiceURL('development', CloudService.ACCOUNT)).toBe('http://192.168.2.236:3077')
  })

  test('leaves the production addresses alone on any page', () => {
    setPageHostname('192.168.2.236')

    expect(getCloudServiceURL('prod', CloudService.AUTH)).toBe('https://auth-api.cardinalapps.cloud')
  })
})

describe('onDevPageHost()', () => {
  test('moves a localhost address onto the page host', () => {
    setPageHostname('10.0.0.5')

    expect(onDevPageHost('http://localhost:3080')).toBe('http://10.0.0.5:3080')
  })

  test('leaves any other address alone', () => {
    setPageHostname('10.0.0.5')

    expect(onDevPageHost('https://auth-api.cardinalapps.cloud')).toBe('https://auth-api.cardinalapps.cloud')
    expect(onDevPageHost('http://localhost.evil.com:3080')).toBe('http://localhost.evil.com:3080')
  })
})

describe('BACKUPS_GATEWAY_HOSTNAME', () => {
  test('is exported and non-empty', () => {
    expect(typeof BACKUPS_GATEWAY_HOSTNAME).toBe('string')
    expect(BACKUPS_GATEWAY_HOSTNAME.length).toBeGreaterThan(0)
  })
})
