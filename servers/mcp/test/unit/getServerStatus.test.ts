import { describe, expect, it } from '@jest/globals'

import { createMediaServerClient } from '../../src/http/client'
import { getServerStatus } from '../../src/tools/getServerStatus'
import { CONFIG, authHeaderOf, stubFetch } from '../helpers/stubFetch'

const HEALTH = '/api/v1/health'
const INSTANCE = '/api/v1/instance'
const VERSIONS = '/api/v1/versions'
const UPDATES = '/api/v1/updates'
const RELEASE_CHANNELS = '/api/v1/release-channels'

const HEALTHY = {
  [HEALTH]: { body: { state: 'normal' } },
  [INSTANCE]: { body: { instanceId: 'abc', serverName: 'Test', kioskMode: false } },
  [VERSIONS]: { body: { cardinal_media_server: '1.2.3', nodejs: '22.0.0' } },
  [UPDATES]: { body: { updateIsAvailable: false } },
  [RELEASE_CHANNELS]: { body: { current: 'stable' } },
}

function runStatus(routes: Parameters<typeof stubFetch>[0]) {
  return getServerStatus(createMediaServerClient(CONFIG, stubFetch(routes)))
}

function payloadOf(result: { content: Array<{ type: string, text?: string }> }) {
  return JSON.parse(result.content.map((part) => part.text ?? '').join('\n'))
}

describe('getServerStatus', () => {
  it('fans out over all five endpoints and reports each one', async () => {
    const result = await runStatus(HEALTHY)

    expect(result.isError).toBeFalsy()

    const payload = payloadOf(result)
    expect(payload.reachable).toBe(true)
    expect(payload.tokenAccepted).toBe(true)
    expect(payload.endpoints.health).toEqual({ state: 'normal' })
    expect(payload.endpoints.instance).toMatchObject({ serverName: 'Test' })
    expect(payload.endpoints.versions).toMatchObject({ cardinal_media_server: '1.2.3' })
    expect(payload.endpoints.updates).toMatchObject({ updateIsAvailable: false })
    expect(payload.endpoints.releaseChannels).toEqual({ current: 'stable' })
  })

  it('still returns the unauthenticated subset when the token is rejected', async () => {
    const result = await runStatus({
      ...HEALTHY,
      [VERSIONS]: { status: 401, body: { code: 'pat_invalid' } },
    })

    expect(result.isError).toBeFalsy()

    const payload = payloadOf(result)
    expect(payload.reachable).toBe(true)
    expect(payload.tokenAccepted).toBe(false)
    expect(payload.endpoints.health).toEqual({ state: 'normal' })
    expect(payload.endpoints.instance).toMatchObject({ serverName: 'Test' })
    expect(payload.endpoints.versions.error).toMatch(/Admin app/)
    expect(payload.notes.join(' ')).toMatch(/token/i)
  })

  // The Media Server rejects a bad token in middleware, before routing, so even
  // the endpoints its spec marks as unauthenticated answer 401 when one is sent.
  // The only way to reach them is to retry with no Authorization header at all.
  it('retries the unauthenticated endpoints with no token when the token is rejected', async () => {
    const rejectIfTokenSent = (body: unknown) => (init: RequestInit) =>
      authHeaderOf(init)
        ? { status: 401, body: { code: 'pat_invalid' } }
        : { status: 200, body }

    const result = await runStatus({
      [HEALTH]: rejectIfTokenSent({ state: 'normal' }),
      [INSTANCE]: rejectIfTokenSent({ serverName: 'Test' }),
      [RELEASE_CHANNELS]: rejectIfTokenSent({ current: 'stable' }),
      [UPDATES]: rejectIfTokenSent({ updateIsAvailable: false }),
      [VERSIONS]: { status: 401, body: { code: 'pat_invalid' } },
    })

    expect(result.isError).toBeFalsy()

    const payload = payloadOf(result)
    expect(payload.reachable).toBe(true)
    expect(payload.tokenAccepted).toBe(false)
    expect(payload.endpoints.health).toEqual({ state: 'normal' })
    expect(payload.endpoints.instance).toMatchObject({ serverName: 'Test' })
    expect(payload.endpoints.releaseChannels).toEqual({ current: 'stable' })
    // Only this one truly needs the token, so it stays an error.
    expect(payload.endpoints.versions.error).toMatch(/Admin app/)
  })

  it('does not repeat the same note once per endpoint', async () => {
    const result = await runStatus({
      ...HEALTHY,
      [HEALTH]: { status: 401, body: { code: 'pat_invalid' } },
      [INSTANCE]: { status: 401, body: { code: 'pat_invalid' } },
      [VERSIONS]: { status: 401, body: { code: 'pat_invalid' } },
    })

    const { notes } = payloadOf(result)
    expect(notes).toHaveLength(new Set(notes).size)
  })

  it('reports a 503 from the update check without failing the tool', async () => {
    const result = await runStatus({
      ...HEALTHY,
      [UPDATES]: { status: 503, body: {} },
    })

    expect(result.isError).toBeFalsy()

    const payload = payloadOf(result)
    expect(payload.reachable).toBe(true)
    expect(payload.endpoints.updates.error).toMatch(/503/)
  })

  it('fails as a whole when the server cannot be reached at all', async () => {
    const unreachable = { throws: new Error('fetch failed') }
    const result = await runStatus({
      [HEALTH]: unreachable,
      [INSTANCE]: unreachable,
      [VERSIONS]: unreachable,
      [UPDATES]: unreachable,
      [RELEASE_CHANNELS]: unreachable,
    })

    expect(result.isError).toBe(true)
    expect(result.content[0].text).toMatch(/unreachable at http:\/\/localhost:3380/)
  })

  it('stays reachable when only some endpoints are unreachable', async () => {
    const result = await runStatus({
      ...HEALTHY,
      [UPDATES]: { throws: new Error('fetch failed') },
    })

    expect(result.isError).toBeFalsy()
    expect(payloadOf(result).reachable).toBe(true)
  })
})
