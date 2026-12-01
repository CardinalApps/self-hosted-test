import { describe, it, expect } from 'vitest'

import { buildServerList, canSwitchUser, DEMO_HOSTED_BY, rowAction } from './serverList'
import type { ServerListInput, ServerRow } from './serverList'
import type { RememberedServerUser } from './memory'

const basement = { instanceId: 'inst-1', name: 'Basement', connectable: true, lastSeen: '2026-11-30T10:00:00Z' }
const cabin = { instanceId: 'inst-2', name: 'Cabin', connectable: false }
const demo = { instanceId: 'cardinal-demo', name: 'Demo server', connectable: true, demo: true }

const input = (over: Partial<ServerListInput> = {}): ServerListInput => ({
  session: 'signed-in',
  serversState: 'loaded',
  servers: [basement, cabin],
  demo,
  probes: {},
  usersOf: () => [],
  connection: 'idle',
  stage: 'dialing',
  ...over,
})

describe('buildServerList', () => {
  it('puts the account\'s servers under My servers and the demo under Public', () => {
    const { mine, public: shared } = buildServerList(input())

    expect(mine.state).toBe('listed')
    expect(mine.rows.map((row) => row.instanceId)).toEqual(['inst-1', 'inst-2'])
    expect(shared.rows.map((row) => row.instanceId)).toEqual(['cardinal-demo'])
  })

  // Signed out, the account's section is an empty state, and the demo is still there to use
  it('shows the demo to a signed-out visitor, with My servers empty and saying why', () => {
    const { mine, public: shared } = buildServerList(input({ session: 'signed-out', servers: [basement] }))

    expect(mine).toEqual({ state: 'signed-out', rows: [] })
    expect(shared.rows).toHaveLength(1)
  })

  it('has no Public rows in an app the demo does not serve', () => {
    expect(buildServerList(input({ demo: undefined })).public.rows).toEqual([])
  })

  it('carries the states of My servers', () => {
    expect(buildServerList(input({ session: 'resuming' })).mine.state).toBe('bootstrapping')
    expect(buildServerList(input({ serversState: 'loading', servers: [] })).mine.state).toBe('loading')
    expect(buildServerList(input({ serversState: 'error', servers: [] })).mine.state).toBe('cloud-unreachable')
    expect(buildServerList(input({ servers: [] })).mine.state).toBe('empty')
  })

  it('reads checking for a row that has not been checked yet', () => {
    const [row] = buildServerList(input()).mine.rows
    expect(row.status).toBe('checking')
    expect(row.name).toBe('Basement')
  })

  it('takes the name, owner, path and status from the row\'s check', () => {
    const [row] = buildServerList(input({
      probes: {
        'inst-1': {
          status: 'remote-access',
          origin: 'https://relay.test',
          path: 'relay',
          serverName: 'Basement NAS',
          publicUsers: { guest: null, owner: { localUserId: 'local-1', name: 'Brian' } },
        },
      },
    })).mine.rows

    expect(row).toMatchObject({ name: 'Basement NAS', hostedBy: 'Brian', path: 'relay', status: 'remote-access' })
  })

  it('names the demo\'s host, which no probe can', () => {
    const [row] = buildServerList(input()).public.rows
    expect(row.hostedBy).toBe(DEMO_HOSTED_BY)
    expect(row.lastUser).toBeUndefined()
  })

  it('names the last one to watch on each server', () => {
    const kid: RememberedServerUser = { kind: 'local', localUserId: 'local-9', username: 'kid', usedAt: 1 }
    const [row] = buildServerList(input({ usersOf: (id) => id === 'inst-1' ? [kid] : [] })).mine.rows
    expect(row.lastUser).toEqual(kid)
  })

  it('marks the current server', () => {
    const { mine } = buildServerList(input({ currentInstanceId: 'inst-1' }))
    expect(mine.rows.map((row) => row.current)).toEqual([true, false])
  })

  // Connecting is shown on the row rather than as a screen of its own
  it('shows the connection on the row it is for', () => {
    const rowsOf = (over: Partial<ServerListInput>) =>
      buildServerList(input({ selectedInstanceId: 'inst-1', ...over })).mine.rows.map((row) => row.connection)

    expect(rowsOf({ connection: 'connecting', stage: 'dialing' })).toEqual(['dialing', 'idle'])
    expect(rowsOf({ connection: 'connecting', stage: 'signing-in' })).toEqual(['signing-in', 'idle'])
    expect(rowsOf({ connection: 'ready' })).toEqual(['connected', 'idle'])
    expect(rowsOf({ failure: 'unlinked' })).toEqual(['failed', 'idle'])
  })

  it('words a failed demo the general way', () => {
    const [row] = buildServerList(input({ selectedInstanceId: 'cardinal-demo', failure: 'server-offline' })).public.rows
    expect(row.failure).toBe('connect-error')
  })
})

describe('rowAction', () => {
  const rowOf = (over: Partial<ServerRow> = {}): ServerRow => ({ ...buildServerList(input()).mine.rows[0], ...over })
  const checks = { cloudSignedIn: true, sessionLive: () => false }

  it('continues as the last one to watch there when that needs no input', () => {
    expect(rowAction(rowOf({ lastUser: { kind: 'cardinal', localUserId: 'l', usedAt: 1 } }), checks))
      .toEqual({ kind: 'connect', identity: { kind: 'cardinal' } })
    expect(rowAction(rowOf({ lastUser: { kind: 'guest', localUserId: 'g', usedAt: 1 } }), checks))
      .toEqual({ kind: 'connect', identity: { kind: 'guest', localUserId: 'g' } })
  })

  it('carries on a live session without signing in again', () => {
    expect(rowAction(rowOf(), { ...checks, sessionLive: (id) => id === 'inst-1' }))
      .toEqual({ kind: 'connect', identity: { kind: 'resume' } })
  })

  it('asks who is watching when nobody was, or the last one needs a password', () => {
    expect(rowAction(rowOf(), checks)).toEqual({ kind: 'choose-user' })
    expect(rowAction(rowOf({ lastUser: { kind: 'local', localUserId: 'l', username: 'kid', usedAt: 1 } }), checks))
      .toEqual({ kind: 'choose-user' })
  })

  // The remembered server was always signed in to as the Cardinal account before users were remembered
  it('continues as the Cardinal account on the remembered server that predates remembering users', () => {
    expect(rowAction(rowOf(), { ...checks, rememberedInstanceId: 'inst-1' }))
      .toEqual({ kind: 'connect', identity: { kind: 'cardinal' } })
  })

  it('signs in to the demo in one click', () => {
    const [row] = buildServerList(input()).public.rows
    expect(rowAction(row, checks)).toEqual({ kind: 'connect' })
  })

  it('asks the cloud again for a server with no Remote Access slot', () => {
    expect(rowAction(rowOf({ connectable: false }), checks)).toEqual({ kind: 'reload' })
  })

  it('does nothing for a row already on its way in', () => {
    expect(rowAction(rowOf({ connection: 'dialing' }), checks)).toEqual({ kind: 'none' })
    expect(rowAction(rowOf({ connection: 'signing-in' }), checks)).toEqual({ kind: 'none' })
  })

  // Choosing a failed row again is its retry
  it('retries a failed row like any other', () => {
    expect(rowAction(rowOf({ connection: 'failed', lastUser: { kind: 'cardinal', localUserId: 'l', usedAt: 1 } }), checks))
      .toEqual({ kind: 'connect', identity: { kind: 'cardinal' } })
  })
})

describe('canSwitchUser', () => {
  it('is offered on the account\'s dialable servers, not the demo', () => {
    const { mine, public: shared } = buildServerList(input())
    expect(mine.rows.map(canSwitchUser)).toEqual([true, false])
    expect(canSwitchUser(shared.rows[0])).toBe(false)
  })
})
