import { describe, it, expect, vi, afterEach } from 'vitest'
import { registerBearerTokenProvider, resetBearerTokenProvider } from '@cardinalapps/topology/src/bearerToken'

import { classifyProbeStatus, probeMediaServerOrigin, INSTANCE_PROBE_PATH } from './probe'

afterEach(() => {
  vi.unstubAllGlobals()
  resetBearerTokenProvider()
})

const respond = (status: number, body?: unknown) => ({
  status,
  json: async () => {
    if (body === undefined) throw new Error('no body')
    return body
  },
}) as unknown as Response

describe('classifyProbeStatus', () => {
  it('passes a 2xx', () => {
    expect(classifyProbeStatus(200)).toBeNull()
    expect(classifyProbeStatus(204)).toBeNull()
  })

  it('names the relay refusals apart from an unreachable server', () => {
    expect(classifyProbeStatus(402)).toBe('relay-quota')
    expect(classifyProbeStatus(429)).toBe('relay-limit')
    expect(classifyProbeStatus(503)).toBe('unreachable')
    expect(classifyProbeStatus(401)).toBe('unreachable')
    expect(classifyProbeStatus(404)).toBe('unreachable')
  })
})

describe('probeMediaServerOrigin', () => {
  it('probes the public instance endpoint on the given base URL', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(respond(200, { instanceId: 'abc' }))

    await probeMediaServerOrigin('https://relay.test/relay/abc', fetchImpl as unknown as typeof fetch)

    expect(fetchImpl).toHaveBeenCalledWith(`https://relay.test/relay/abc${INSTANCE_PROBE_PATH}`)
  })

  it('carries the cloud token by default, which is what the relay admits a probe on', async () => {
    registerBearerTokenProvider(async () => 'cloud-token')
    const fetchMock = vi.fn().mockResolvedValue(respond(200, { instanceId: 'abc' }))
    vi.stubGlobal('fetch', fetchMock)

    const outcome = await probeMediaServerOrigin('https://relay.test/relay/abc')

    expect(outcome.ok).toBe(true)
    expect(fetchMock.mock.calls[0][0]).toBe(`https://relay.test/relay/abc${INSTANCE_PROBE_PATH}`)
    expect(new Headers((fetchMock.mock.calls[0][1] as RequestInit).headers).get('CardinalTolkien')).toBe('cloud-token')
  })

  it('returns the instance body on success', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(respond(200, { instanceId: 'abc', serverName: 'Basement' }))

    const outcome = await probeMediaServerOrigin('https://server.test', fetchImpl as unknown as typeof fetch)

    expect(outcome).toEqual({ ok: true, instance: { instanceId: 'abc', serverName: 'Basement' } })
  })

  it('still succeeds when the body is not JSON', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(respond(200))

    expect(await probeMediaServerOrigin('https://server.test', fetchImpl as unknown as typeof fetch))
      .toEqual({ ok: true, instance: {} })
  })

  it('reports a relay quota refusal', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(respond(402, { error: 'quota_exceeded' }))

    expect(await probeMediaServerOrigin('https://relay.test', fetchImpl as unknown as typeof fetch))
      .toEqual({ ok: false, reason: 'relay-quota' })
  })

  it('reports a relay session limit', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(respond(429, { error: 'too_many_concurrent_sessions' }))

    expect(await probeMediaServerOrigin('https://relay.test', fetchImpl as unknown as typeof fetch))
      .toEqual({ ok: false, reason: 'relay-limit' })
  })

  it('sends no signal when it is given no budget', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(respond(200, { instanceId: 'abc' }))

    await probeMediaServerOrigin('https://server.test', fetchImpl as unknown as typeof fetch)

    expect(fetchImpl).toHaveBeenCalledWith(`https://server.test${INSTANCE_PROBE_PATH}`)
  })

  /* An address that drops packets rather than refusing them answers neither way, and the gate is
     showing a blank screen for as long as it waits. */
  it('gives up on an origin that never answers within its budget', async () => {
    const fetchImpl = vi.fn((_input: RequestInfo | URL, init?: RequestInit) => new Promise<Response>(
      (_resolve, reject) => init?.signal?.addEventListener('abort', () => reject(new Error('aborted'))),
    ))

    const outcome = await probeMediaServerOrigin('https://gone.test', fetchImpl as unknown as typeof fetch, 5)

    expect(outcome).toEqual({ ok: false, reason: 'unreachable' })
  })

  it('gives up when the caller cancels it', async () => {
    const controller = new AbortController()
    const fetchImpl = vi.fn((_input: RequestInfo | URL, init?: RequestInit) => new Promise<Response>(
      (_resolve, reject) => init?.signal?.addEventListener('abort', () => reject(new Error('aborted'))),
    ))

    const pending = probeMediaServerOrigin('https://slow.test', fetchImpl as unknown as typeof fetch, undefined, controller.signal)
    controller.abort()

    expect(await pending).toEqual({ ok: false, reason: 'unreachable' })
  })

  it('treats a network failure as unreachable', async () => {
    const fetchImpl = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'))

    expect(await probeMediaServerOrigin('https://server.test', fetchImpl as unknown as typeof fetch))
      .toEqual({ ok: false, reason: 'unreachable' })
  })
})
