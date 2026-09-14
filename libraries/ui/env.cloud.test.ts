import { describe, it, expect, beforeEach } from 'vitest'

import * as defaultEnv from './env'
import * as cloudEnv from './env.cloud'
import {
  getMediaServerConnectionKind,
  isRelayedConnection,
  setMediaServerHost,
  subscribeToMediaServerHost,
} from './env.cloud'

describe('env.cloud', () => {
  beforeEach(() => {
    setMediaServerHost(null)
  })

  /* The cloud build swaps this module in for env.ts through a bundler alias, so anything the
     library imports from env.ts has to exist here under the same name. */
  it('exports every name the default env module exports', () => {
    for (const name of Object.keys(defaultEnv)) {
      expect(cloudEnv).toHaveProperty(name)
    }
  })

  it('has no media server origin until one is set', () => {
    expect(cloudEnv.MEDIA_SERVER_HOST).toBeNull()
  })

  it('exposes the origin set at runtime', () => {
    setMediaServerHost('https://abc.connect.cardinalapps.host', 'direct')

    expect(cloudEnv.MEDIA_SERVER_HOST).toBe('https://abc.connect.cardinalapps.host')
  })

  it('switches to another origin when the user picks a different server', () => {
    setMediaServerHost('https://abc.connect.cardinalapps.host', 'direct')
    setMediaServerHost('https://relay.cardinalapps.host/relay/abc', 'relay')

    expect(cloudEnv.MEDIA_SERVER_HOST).toBe('https://relay.cardinalapps.host/relay/abc')
  })

  it('clears the origin when set back to null', () => {
    setMediaServerHost('https://abc.connect.cardinalapps.host', 'direct')
    setMediaServerHost(null)

    expect(cloudEnv.MEDIA_SERVER_HOST).toBeNull()
  })

  it('knows when the origin is the relay, and forgets it with the origin', () => {
    expect(isRelayedConnection()).toBe(false)

    setMediaServerHost('https://relay.cardinalapps.host/relay/abc', 'relay')
    expect(isRelayedConnection()).toBe(true)

    setMediaServerHost('https://abc.connect.cardinalapps.host', 'direct')
    expect(isRelayedConnection()).toBe(false)

    setMediaServerHost('https://relay.cardinalapps.host/relay/abc', 'relay')
    setMediaServerHost(null)
    expect(isRelayedConnection()).toBe(false)
  })

  it('names the path the origin was set over, and forgets it with the origin', () => {
    expect(getMediaServerConnectionKind()).toBeNull()

    setMediaServerHost('https://abc.connect.cardinalapps.host', 'direct')
    expect(getMediaServerConnectionKind()).toBe('direct')

    setMediaServerHost('https://relay.cardinalapps.host/relay/abc', 'relay')
    expect(getMediaServerConnectionKind()).toBe('relay')

    setMediaServerHost(null)
    expect(getMediaServerConnectionKind()).toBeNull()
  })

  it('drops a trailing slash so that appended paths keep a single separator', () => {
    setMediaServerHost('https://abc.connect.cardinalapps.host/', 'direct')

    expect(`${cloudEnv.MEDIA_SERVER_HOST}/api/v1/instance`).toBe('https://abc.connect.cardinalapps.host/api/v1/instance')
  })

  /* A stream a media element is already playing keeps the URL it was created with, so whoever holds
     one has to hear about a move to another path to the same server. */
  it('tells subscribers when the origin or the path to it changes', () => {
    const heard: unknown[][] = []
    subscribeToMediaServerHost((origin, kind) => heard.push([origin, kind]))

    setMediaServerHost('https://abc.connect.cardinalapps.host', 'direct')
    setMediaServerHost('https://relay.cardinalapps.host/relay/abc', 'relay')
    setMediaServerHost(null)

    expect(heard).toEqual([
      ['https://abc.connect.cardinalapps.host', 'direct'],
      ['https://relay.cardinalapps.host/relay/abc', 'relay'],
      [null, null],
    ])
  })

  it('stays quiet when the origin is set to what it already is', () => {
    setMediaServerHost('https://abc.connect.cardinalapps.host', 'direct')

    const heard: unknown[][] = []
    subscribeToMediaServerHost((origin, kind) => heard.push([origin, kind]))

    setMediaServerHost('https://abc.connect.cardinalapps.host', 'direct')
    setMediaServerHost('https://abc.connect.cardinalapps.host/', 'direct')

    expect(heard).toEqual([])
  })

  it('stops telling a subscriber that has unsubscribed', () => {
    const heard: unknown[][] = []
    const unsubscribe = subscribeToMediaServerHost((origin, kind) => heard.push([origin, kind]))

    setMediaServerHost('https://abc.connect.cardinalapps.host', 'direct')
    unsubscribe()
    setMediaServerHost('https://relay.cardinalapps.host/relay/abc', 'relay')

    expect(heard).toEqual([['https://abc.connect.cardinalapps.host', 'direct']])
  })

  it('points at the cloud service hosts in a production build', () => {
    expect(cloudEnv.CLOUD_AUTH_HOST).toBe('https://auth-api.cardinalapps.cloud')
    expect(cloudEnv.ACCOUNT_APP_HOST).toBe('https://account.cardinalapps.cloud')
  })
})

describe('env', () => {
  it('resolves the same cloud service hosts as a Cardinal-hosted build', () => {
    expect(defaultEnv.CLOUD_AUTH_HOST).toBe('https://auth-api.cardinalapps.cloud')
    expect(defaultEnv.ACCOUNT_APP_HOST).toBe('https://account.cardinalapps.cloud')
  })

  it('resolves the media server origin from the window origin in a production build', () => {
    expect(defaultEnv.MEDIA_SERVER_HOST).toBe(window.location.origin)
  })

  it('is never relayed', () => {
    expect(defaultEnv.isRelayedConnection()).toBe(false)
  })

  it('has no origin changes to report', () => {
    const heard: unknown[] = []
    const unsubscribe = defaultEnv.subscribeToMediaServerHost((origin) => heard.push(origin))

    expect(heard).toEqual([])
    expect(unsubscribe).toBeTypeOf('function')
  })
})
