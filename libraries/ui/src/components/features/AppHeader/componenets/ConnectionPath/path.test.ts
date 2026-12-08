import { describe, it, expect } from 'vitest'
import type { ResolvedConnection } from '@cardinalapps/remote-access/src/resolve'

import { connectionHost, connectionPath } from './path'

const lan: ResolvedConnection = {
  kind: 'direct',
  origin: 'https://192-168-2-50.a.connect.cardinalapps.host:24900',
  candidate: { kind: 'lan', hostname: '192-168-2-50.a.connect.cardinalapps.host', port: 24900, url: 'https://192-168-2-50.a.connect.cardinalapps.host:24900' },
  attemptedAt: 1000,
}

const wan: ResolvedConnection = {
  kind: 'direct',
  origin: 'https://a.connect.cardinalapps.host:24900',
  candidate: { kind: 'wan', hostname: 'a.connect.cardinalapps.host', port: 24900, url: 'https://a.connect.cardinalapps.host:24900' },
  attemptedAt: 1000,
}

describe('connectionPath', () => {
  // A self-hosted app, or a cloud app with no server yet, has no path to name
  it('names nothing without a connection kind', () => {
    expect(connectionPath(null)).toBeNull()
    expect(connectionPath(null, lan)).toBeNull()
  })

  it('reads the relay off the env module alone', () => {
    expect(connectionPath('relay')).toBe('relay')
  })

  // A walk that found a direct path the app is not on yet does not make the relay a direct connection
  it('keeps a relayed connection as the relay whatever the walk found', () => {
    expect(connectionPath('relay', lan)).toBe('relay')
  })

  it('refines a direct connection to the kind of candidate the walk landed on', () => {
    expect(connectionPath('direct', lan)).toBe('lan')
    expect(connectionPath('direct', wan)).toBe('wan')
  })

  // A resumed visit is pointed at last time's origin before the walk has said which kind it was
  it('says direct until the walk has answered', () => {
    expect(connectionPath('direct')).toBe('direct')
    expect(connectionPath('direct', { kind: 'relay', origin: 'https://relay.test/relay/a', attemptedAt: 1 })).toBe('direct')
    expect(connectionPath('direct', { kind: 'offline', attemptedAt: 1 })).toBe('direct')
  })
})

describe('connectionPath on a cloud-hosted bundle with no word from the env module', () => {
  it("takes the walk's answer, which is what a story seeds", () => {
    expect(connectionPath(null, lan, true)).toBe('lan')
    expect(connectionPath(null, wan, true)).toBe('wan')
    expect(connectionPath(null, { kind: 'relay', origin: 'https://relay.test/relay/a', attemptedAt: 1 }, true)).toBe('relay')
  })

  it('still names nothing without a walk, or with a walk that found the server offline', () => {
    expect(connectionPath(null, undefined, true)).toBeNull()
    expect(connectionPath(null, { kind: 'offline', attemptedAt: 1 }, true)).toBeNull()
  })

  // The env module's word outranks the walk's whenever it has one
  it('does not let the walk overrule a relayed connection', () => {
    expect(connectionPath('relay', lan, true)).toBe('relay')
  })
})

describe('connectionHost', () => {
  it('shows the host and port, not the scheme or the relay path', () => {
    expect(connectionHost('https://192-168-2-50.a.connect.cardinalapps.host:24900')).toBe('192-168-2-50.a.connect.cardinalapps.host:24900')
    expect(connectionHost('https://relay.cardinalapps.host/relay/abc')).toBe('relay.cardinalapps.host')
    expect(connectionHost('https://a.connect.cardinalapps.host')).toBe('a.connect.cardinalapps.host')
  })

  it('falls back to the origin as written when it is not a URL', () => {
    expect(connectionHost('not a url')).toBe('not a url')
  })
})
