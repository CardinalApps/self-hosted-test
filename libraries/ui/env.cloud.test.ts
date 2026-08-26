import { describe, it, expect, beforeEach } from 'vitest'

import * as defaultEnv from './env'
import * as cloudEnv from './env.cloud'
import { setMediaServerHost } from './env.cloud'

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
    setMediaServerHost('https://abc.connect.cardinalapps.host')

    expect(cloudEnv.MEDIA_SERVER_HOST).toBe('https://abc.connect.cardinalapps.host')
  })

  it('switches to another origin when the user picks a different server', () => {
    setMediaServerHost('https://abc.connect.cardinalapps.host')
    setMediaServerHost('https://relay.cardinalapps.host/abc')

    expect(cloudEnv.MEDIA_SERVER_HOST).toBe('https://relay.cardinalapps.host/abc')
  })

  it('clears the origin when set back to null', () => {
    setMediaServerHost('https://abc.connect.cardinalapps.host')
    setMediaServerHost(null)

    expect(cloudEnv.MEDIA_SERVER_HOST).toBeNull()
  })

  it('drops a trailing slash so that appended paths keep a single separator', () => {
    setMediaServerHost('https://abc.connect.cardinalapps.host/')

    expect(`${cloudEnv.MEDIA_SERVER_HOST}/api/v1/instance`).toBe('https://abc.connect.cardinalapps.host/api/v1/instance')
  })

  it('keeps the cloud service hosts identical to the default env module', () => {
    expect(cloudEnv.CLOUD_AUTH_HOST).toBe(defaultEnv.CLOUD_AUTH_HOST)
    expect(cloudEnv.ACCOUNT_APP_HOST).toBe(defaultEnv.ACCOUNT_APP_HOST)
  })
})

describe('env', () => {
  it('resolves the media server origin from the window origin in a production build', () => {
    expect(defaultEnv.MEDIA_SERVER_HOST).toBe(window.location.origin)
  })
})
