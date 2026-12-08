// @ts-nocheck — exercises type-narrowing on discriminated unions at runtime.
// The compile-time guarantees are covered by the dedicated `types.compile.test-d.ts`
// patterns; here we just verify the shape is usable at runtime.

import {
  test,
  expect,
  describe,
} from '@jest/globals'

import type {
  ConnectionInfo,
  MediaToServerMessage,
  ServerToMediaMessage,
  CertPayload,
} from '../src'

describe('discriminated unions narrow on `type`', () => {
  test('MediaToServerMessage register branch', () => {
    const msg: MediaToServerMessage = {
      type: 'register',
      instanceId: 'abc',
      publicPort: 24900,
      localIps: ['10.0.0.5'],
      version: '0.1.0',
    }
    if (msg.type === 'register') {
      expect(msg.instanceId).toBe('abc')
      expect(msg.publicPort).toBe(24900)
      expect(msg.localIps).toEqual(['10.0.0.5'])
    } else {
      throw new Error('narrowing failed')
    }
  })

  test('MediaToServerMessage register accepts optional byoHostname (Path 1)', () => {
    const msg: MediaToServerMessage = {
      type: 'register',
      instanceId: 'abc',
      publicPort: 24900,
      localIps: [],
      version: '0.1.0',
      byoHostname: 'media.example.com',
    }
    if (msg.type === 'register') {
      expect(msg.byoHostname).toBe('media.example.com')
    }
  })

  test('MediaToServerMessage register accepts an optional localPort', () => {
    const msg: MediaToServerMessage = {
      type: 'register',
      instanceId: 'abc',
      publicPort: 41234,
      localPort: 24900,
      localIps: ['10.0.0.5'],
      version: '0.1.0',
    }
    if (msg.type === 'register') {
      expect(msg.localPort).toBe(24900)
      expect(msg.publicPort).toBe(41234)
    }
  })

  test('ServerToMediaMessage registered branch carries optional cert', () => {
    const cert: CertPayload = {
      cert_pem: '-----BEGIN CERTIFICATE-----',
      key_pem: '-----BEGIN PRIVATE KEY-----',
      not_after: '2027-01-01T00:00:00.000Z',
    }
    const msg: ServerToMediaMessage = {
      type: 'registered',
      publicIp: '203.0.113.5',
      hostname: 'abc.connect.cardinalapps.host',
      signingKey: 'base64-key',
      cert,
      config: { foo: 'bar' },
    }
    if (msg.type === 'registered') {
      expect(msg.cert?.cert_pem).toMatch(/CERTIFICATE/)
      expect(msg.hostname).toBe('abc.connect.cardinalapps.host')
    }
  })

  test('ServerToMediaMessage registered config carries the optional relayHostname', () => {
    const msg: ServerToMediaMessage = {
      type: 'registered',
      publicIp: '203.0.113.5',
      hostname: 'abc.connect.cardinalapps.host',
      signingKey: 'base64-key',
      config: { relayHostname: 'relay.cardinalapps.host' },
    }
    if (msg.type === 'registered') {
      expect(msg.config.relayHostname).toBe('relay.cardinalapps.host')
    }
  })

  test('ConfigUpdatePayload carries the optional relayHostname', () => {
    const msg: ServerToMediaMessage = {
      type: 'config:update',
      relayHostname: 'relay.cardinalapps.host',
    }
    if (msg.type === 'config:update') {
      expect(msg.relayHostname).toBe('relay.cardinalapps.host')
    }
  })

  test('ConnectionInfo offline server omits direct block and has no candidates', () => {
    const info: ConnectionInfo = {
      online: false,
      candidates: [],
      relay: { url: 'https://relay.cardinalapps.host/relay/abc', enabled: false },
    }
    expect(info.direct).toBeUndefined()
    expect(info.relay.enabled).toBe(false)
  })

  test('ConnectionInfo candidates order LAN before WAN', () => {
    const info: ConnectionInfo = {
      online: true,
      candidates: [
        { kind: 'lan', hostname: '192-168-1-40.abc.connect.cardinalapps.host', port: 32400 },
        { kind: 'wan', hostname: '203-0-113-4.abc.connect.cardinalapps.host', port: 32400 },
      ],
      relay: { url: 'https://relay.cardinalapps.host/relay/abc', enabled: true },
    }
    expect(info.candidates[0].kind).toBe('lan')
    expect(info.candidates.map((c) => c.kind)).toEqual(['lan', 'wan'])
  })

  test('ServerToMediaMessage cert:pending narrows on subject and attempt', () => {
    const msg: ServerToMediaMessage = {
      type: 'cert:pending',
      subject: '*.abc.connect.cardinalapps.host',
      attempt: 1,
    }
    if (msg.type === 'cert:pending') {
      expect(msg.subject).toBe('*.abc.connect.cardinalapps.host')
      expect(msg.attempt).toBe(1)
    } else {
      throw new Error('narrowing failed')
    }
  })

  test('ServerToMediaMessage cert:failed carries the reason and the retry time', () => {
    const msg: ServerToMediaMessage = {
      type: 'cert:failed',
      reason: 'DNS-01 propagation timed out',
      retryAt: '2026-01-01T01:00:00.000Z',
      attempt: 2,
    }
    if (msg.type === 'cert:failed') {
      expect(msg.reason).toBe('DNS-01 propagation timed out')
      expect(msg.retryAt).toBe('2026-01-01T01:00:00.000Z')
      expect(msg.attempt).toBe(2)
    } else {
      throw new Error('narrowing failed')
    }
  })

  // A ceiling suspending issuance has no window end to quote, so the field is nullable, not absent.
  test('ServerToMediaMessage cert:failed accepts a null retryAt', () => {
    const msg: ServerToMediaMessage = {
      type: 'cert:failed',
      reason: 'issuance suspended for this account',
      retryAt: null,
      attempt: 7,
    }
    if (msg.type === 'cert:failed') {
      expect(msg.retryAt).toBeNull()
    }
  })

  test('relay:http:request narrows on path/method/headers', () => {
    const msg: ServerToMediaMessage = {
      type: 'relay:http:request',
      requestId: 'r-1',
      method: 'GET',
      path: '/api/user',
      headers: { authorization: 'Bearer x' },
    }
    if (msg.type === 'relay:http:request') {
      expect(msg.method).toBe('GET')
      expect(msg.headers.authorization).toBe('Bearer x')
    }
  })
})
