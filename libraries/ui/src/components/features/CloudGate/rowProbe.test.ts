import { describe, it, expect, vi } from 'vitest'

import { DEMO_MEDIA_SERVER } from '@cardinalapps/topology/src/media-server/demo'
import { MatchmakerUnavailableError, ServerNotFoundError } from '@cardinalapps/remote-access/src/errors'

import { probeServerRow, runLimited } from './rowProbe'
import type { RowProbeDeps } from './rowProbe'

const server = { instanceId: 'inst-1', name: 'Basement', connectable: true }
const users = { guest: { localUserId: 'local-guest' }, owner: { localUserId: 'local-1', name: 'Brian' } }

const lan = { kind: 'lan' as const, hostname: '192.168.1.40', port: 24900, url: 'https://lan.test' }
const wan = { kind: 'wan' as const, hostname: 'wan.test', port: 443, url: 'https://wan.test' }

const deps = (over: Partial<RowProbeDeps> = {}): RowProbeDeps => ({
  negotiate: vi.fn(async () => ({ kind: 'direct' as const, url: wan.url, candidates: [wan], fallbackRelayUrl: null })),
  walk: vi.fn(async () => ({ kind: 'direct' as const, origin: wan.url, candidate: wan, attemptedAt: 0 })),
  probe: vi.fn(async () => ({ ok: true, instance: { instanceId: 'inst-1', serverName: 'Basement NAS' } })),
  publicUsers: vi.fn(async () => users),
  ...over,
})

const check = (over: Partial<RowProbeDeps> = {}, row = server) => probeServerRow(row, deps(over), new AbortController().signal)

describe('probeServerRow', () => {
  it('reports a direct WAN answer as reachable, with the server\'s own name and sign-in list', async () => {
    expect(await check()).toEqual({
      status: 'reachable',
      origin: wan.url,
      path: 'direct',
      serverName: 'Basement NAS',
      publicUsers: users,
    })
  })

  it('tells a LAN answer apart, since that is the browser being on the same network', async () => {
    const result = await check({ walk: async () => ({ kind: 'direct', origin: lan.url, candidate: lan, attemptedAt: 0 }) })
    expect(result).toMatchObject({ status: 'on-this-network', path: 'direct' })
  })

  it('reports the relay as Remote Access', async () => {
    const result = await check({ walk: async () => ({ kind: 'relay', origin: 'https://relay.test/r/inst-1', attemptedAt: 0 }) })
    expect(result).toMatchObject({ status: 'remote-access', path: 'relay', origin: 'https://relay.test/r/inst-1' })
  })

  it('reports the relay refusing as such', async () => {
    const relay = { walk: async () => ({ kind: 'relay' as const, origin: 'https://relay.test/r/inst-1', attemptedAt: 0 }) }

    expect(await check({ ...relay, probe: async () => ({ ok: false, reason: 'relay-quota' as const }) })).toEqual({ status: 'relay-quota' })
    expect(await check({ ...relay, probe: async () => ({ ok: false, reason: 'relay-limit' as const }) })).toEqual({ status: 'relay-limit' })
  })

  // Offline is the matchmaker's word; not responding is the server's silence
  it('tells offline from not responding', async () => {
    expect(await check({ negotiate: async () => ({ kind: 'offline' }) })).toEqual({ status: 'offline' })
    expect(await check({ walk: async () => ({ kind: 'offline', attemptedAt: 0 }) })).toEqual({ status: 'not-responding' })
    expect(await check({ walk: async () => { throw new Error('boom') } })).toEqual({ status: 'not-responding' })
    expect(await check({ probe: async () => ({ ok: false, reason: 'unreachable' as const }) })).toEqual({ status: 'not-responding' })
  })

  it('reads a server the matchmaker does not know as having no Remote Access, and a matchmaker that does not answer as unknown', async () => {
    expect(await check({ negotiate: async () => { throw new ServerNotFoundError('no') } })).toEqual({ status: 'no-remote-access' })
    expect(await check({ negotiate: async () => { throw new MatchmakerUnavailableError('down') } })).toEqual({ status: 'unknown' })
  })

  it('does not dial a server holding no Remote Access slot', async () => {
    const negotiate = vi.fn()
    expect(await check({ negotiate }, { ...server, connectable: false })).toEqual({ status: 'no-remote-access' })
    expect(negotiate).not.toHaveBeenCalled()
  })

  it('probes the demo at its own address, without the matchmaker', async () => {
    const negotiate = vi.fn()
    const probe = vi.fn<RowProbeDeps['probe']>(async () => ({ ok: true, instance: {} }))

    const result = await check({ negotiate, probe }, { instanceId: 'cardinal-demo', name: 'Demo', connectable: true, demo: true } as never)

    expect(negotiate).not.toHaveBeenCalled()
    expect(probe.mock.calls[0][0]).toBe(DEMO_MEDIA_SERVER.origin)
    expect(result).toMatchObject({ status: 'reachable', path: 'direct', origin: DEMO_MEDIA_SERVER.origin })
  })

  it('rejects once cancelled, so a stale answer is never reported', async () => {
    const controller = new AbortController()
    const pending = probeServerRow(server, deps({
      negotiate: async () => {
        controller.abort()
        return { kind: 'offline' }
      },
    }), controller.signal)

    await expect(pending).rejects.toThrow()
  })
})

describe('runLimited', () => {
  it('keeps at most the limit in flight and runs everything', async () => {
    let inFlight = 0
    let most = 0
    const done: number[] = []

    await runLimited([1, 2, 3, 4, 5, 6, 7], 3, async (item) => {
      inFlight += 1
      most = Math.max(most, inFlight)
      await new Promise((resolve) => setTimeout(resolve, 1))
      inFlight -= 1
      done.push(item)
    })

    expect(most).toBe(3)
    expect(done.sort()).toEqual([1, 2, 3, 4, 5, 6, 7])
  })

  it('carries on past a task that fails', async () => {
    const done: number[] = []
    await runLimited([1, 2, 3], 1, async (item) => {
      if (item === 2) throw new Error('no')
      done.push(item)
    })
    expect(done).toEqual([1, 3])
  })

  it('starts nothing new once aborted', async () => {
    const controller = new AbortController()
    const started: number[] = []

    await runLimited([1, 2, 3, 4], 1, async (item) => {
      started.push(item)
      if (item === 2) controller.abort()
    }, controller.signal)

    expect(started).toEqual([1, 2])
  })
})
