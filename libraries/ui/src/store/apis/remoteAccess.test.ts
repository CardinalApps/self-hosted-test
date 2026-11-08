import { describe, it, expect } from 'vitest'

import { connectDisplay, connectRefusalMessage, connectUrls, parseVanityError } from './remoteAccess'
import type { ConnectStatus } from './remoteAccess'

const status = (overrides: Partial<ConnectStatus> = {}): ConnectStatus => ({
  enabled: true,
  state: 'connected',
  hostname: 'a1b2c3d4.connect.cardinalapps.host',
  vanityHostname: null,
  signingKeyFingerprint: null,
  tokenExpiresAt: null,
  publicPort: 8443,
  directUrl: 'https://a1b2c3d4.connect.cardinalapps.host:8443',
  relayUrl: null,
  https: { state: 'running', port: 8443, certExpiresAt: null, lastError: null },
  ...overrides,
})

describe('connectRefusalMessage', () => {
  it("reads the Media Server's message for a refused enable or disable", () => {
    const message = 'Cardinal Cloud needs you to sign in to this server again.'
    expect(connectRefusalMessage({ status: 403, data: { statusCode: 403, message, code: 'instance_mismatch' } })).toBe(message)
    expect(connectRefusalMessage({ status: 409, data: { statusCode: 409, message: 'Every server slot is in use.' } })).toBe('Every server slot is in use.')
  })

  // That refusal is the queue entry, which the card shows as a wait rather than an error.
  it('has nothing to say about a refusal for want of access', () => {
    expect(connectRefusalMessage({ status: 403, data: { message: 'Not yet.', code: 'service_access_required' } })).toBeNull()
  })

  it('has nothing to say without a message', () => {
    expect(connectRefusalMessage({ status: 500, data: {} })).toBeNull()
    expect(connectRefusalMessage({ status: 'FETCH_ERROR', error: 'TypeError: Failed to fetch' })).toBeNull()
    expect(connectRefusalMessage({ status: 500, data: { message: ['not', 'a', 'string'] } })).toBeNull()
  })
})

describe('parseVanityError', () => {
  it('reads the Remote Access Server codes the media server passes through', () => {
    expect(parseVanityError({ status: 422, data: { error: 'invalid_name' } }).code).toBe('invalid_name')
    expect(parseVanityError({ status: 409, data: { error: 'name_unavailable' } }).code).toBe('name_unavailable')
    expect(parseVanityError({ status: 503, data: { error: 'vanity_disabled' } }).code).toBe('vanity_disabled')
  })

  it('keeps the numbers that the copy has to quote', () => {
    expect(parseVanityError({ status: 409, data: { error: 'label_limit_reached', limit: 3 } })).toMatchObject({
      code: 'label_limit_reached',
      limit: 3,
    })
    expect(parseVanityError({ status: 429, data: { error: 'rename_cooldown', retryAfterSeconds: 604800 } })).toMatchObject({
      code: 'rename_cooldown',
      retryAfterSeconds: 604800,
    })
  })

  it('reads a deferred certificate off a body that also carries the vanity view', () => {
    const error = parseVanityError({
      status: 402,
      data: { error: 'cert_unavailable', labels: ['brianflix'], primary: 'brianflix', state: 'pending' },
    })

    expect(error.code).toBe('cert_unavailable')
    expect(error.status).toBe(402)
  })

  /* Nest owns the 400, so its body has no vanity code in it — and `error` there is the HTTP status
     text, which must not be mistaken for one of the Remote Access Server's codes. */
  it('treats the media server\'s own 400 as the feature being unavailable', () => {
    const error = parseVanityError({
      status: 400,
      data: { statusCode: 400, message: 'Remote Access is not enabled on this server.', error: 'Bad Request' },
    })

    expect(error.code).toBe('not_available')
  })

  it('falls back to unknown for anything else', () => {
    expect(parseVanityError({ status: 'FETCH_ERROR', error: 'offline' })).toMatchObject({ code: 'unknown', status: null })
    expect(parseVanityError(undefined).code).toBe('unknown')
    expect(parseVanityError({ status: 500, data: { error: 'internal_error' } }).code).toBe('unknown')
  })
})

describe('connectUrls', () => {
  it('derives the vanity URL from the assigned one while the name is still pending', () => {
    expect(connectUrls(status(), 'brianflix')).toEqual({
      assigned: 'https://a1b2c3d4.connect.cardinalapps.host:8443',
      vanity: 'https://brianflix.connect.cardinalapps.host:8443',
    })
  })

  // Once the name is live the media server's directUrl already points at it, so the assigned row has to be rebuilt
  it('keeps the assigned URL reachable once the vanity name is live', () => {
    const live = status({
      vanityHostname: 'brianflix.connect.cardinalapps.host',
      directUrl: 'https://brianflix.connect.cardinalapps.host:8443',
    })

    expect(connectUrls(live, 'brianflix')).toEqual({
      assigned: 'https://a1b2c3d4.connect.cardinalapps.host:8443',
      vanity: 'https://brianflix.connect.cardinalapps.host:8443',
    })
  })

  it('omits the port when the server is reachable on 443', () => {
    const portless = status({ publicPort: 443, directUrl: 'https://a1b2c3d4.connect.cardinalapps.host' })

    expect(connectUrls(portless, 'brianflix')).toEqual({
      assigned: 'https://a1b2c3d4.connect.cardinalapps.host',
      vanity: 'https://brianflix.connect.cardinalapps.host',
    })
  })

  it('has no URLs to offer before the server is registered', () => {
    expect(connectUrls(status({ hostname: null, directUrl: null }), 'brianflix')).toEqual({ assigned: null, vanity: null })
    expect(connectUrls(undefined, 'brianflix')).toEqual({ assigned: null, vanity: null })
  })

  it('has no vanity URL without a name', () => {
    expect(connectUrls(status(), null).vanity).toBeNull()
  })
})

describe('connectDisplay', () => {
  it('is connected only when a live certificate backs the channel', () => {
    const live = status({ certificate: { state: 'live', reason: null, retryAt: null, expiresAt: '2026-12-01T00:00:00.000Z' } })

    expect(connectDisplay(live)).toEqual({
      state: 'connected',
      certificate: 'live',
      reason: null,
      retryAt: null,
    })
  })

  // The bug this state exists for: the channel is up, so the card used to claim a direct URL it had none of
  it('reports a connected channel with a failed certificate as relay only, with the reason and retry', () => {
    const failed = status({
      certificate: {
        state: 'failed',
        reason: 'dns-01 challenge timed out',
        retryAt: '2026-09-12T18:42:00.000Z',
        expiresAt: null,
      },
    })

    expect(connectDisplay(failed)).toEqual({
      state: 'relay_only',
      certificate: 'failed',
      reason: 'dns-01 challenge timed out',
      retryAt: '2026-09-12T18:42:00.000Z',
    })
  })

  it('reports a pending certificate as relay only', () => {
    const pending = status({ certificate: { state: 'pending', reason: null, retryAt: null, expiresAt: null } })

    expect(connectDisplay(pending)).toMatchObject({ state: 'relay_only', certificate: 'pending' })
  })

  /* `none` is Remote Access off or a server that has not registered — neither of which is something
     to claim a connection over, however the control channel reports itself. */
  it('has nothing to claim for a certificate state of none', () => {
    const none = status({ certificate: { state: 'none', reason: null, retryAt: null, expiresAt: null } })

    expect(connectDisplay(none)).toMatchObject({ state: 'disconnected', certificate: 'none' })
  })

  it('is disconnected whenever the channel is not connected, whatever the certificate says', () => {
    const certificate = { state: 'live' as const, reason: null, retryAt: null, expiresAt: null }

    expect(connectDisplay(status({ state: 'connecting', certificate })).state).toBe('disconnected')
    expect(connectDisplay(status({ state: 'not_approved', certificate })).state).toBe('disconnected')
    expect(connectDisplay(status({ state: 'suspended', certificate })).state).toBe('disconnected')
    expect(connectDisplay(status({ state: 'auth_failed', certificate })).state).toBe('disconnected')
  })

  it('has nothing to report before the first status lands', () => {
    expect(connectDisplay(undefined)).toEqual({
      state: 'disconnected',
      certificate: 'none',
      reason: null,
      retryAt: null,
    })
  })

  /* A Media Server from before the field sends no certificate at all. Its running listener is proof
     of one, which keeps the card reading as it did against an old server. */
  it('reads a missing certificate off the HTTPS listener', () => {
    expect(connectDisplay(status())).toMatchObject({ state: 'connected', certificate: 'live' })

    const stopped = status({ https: { state: 'stopped', port: null, certExpiresAt: null, lastError: null } })
    expect(connectDisplay(stopped)).toMatchObject({ state: 'relay_only', certificate: 'pending' })

    const errored = status({ https: { state: 'error', port: 8443, certExpiresAt: null, lastError: 'EADDRINUSE' } })
    expect(connectDisplay(errored)).toMatchObject({ state: 'relay_only', certificate: 'pending' })
  })
})
