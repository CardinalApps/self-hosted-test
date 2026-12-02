import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import type { Root } from 'react-dom/client'
import { Provider } from 'react-redux'

import useCloudGateRuntime from './useCloudGateRuntime'
import type { CloudGateRuntime } from './useCloudGateRuntime'
import useServerList from './useServerList'
import type { ServerListModel } from './useServerList'
import useWhosWatching from './useWhosWatching'
import type { WhosWatchingModel } from './useWhosWatching'
import type { RowProbeDeps } from './rowProbe'
import type { ServerRow } from './serverList'
import { rememberServerUser } from './memory'
import { store } from '../../../store'
import { setJWT, JWT_TYPE } from '../../../lib/auth/jwt'
import { CardinalApp } from '../../../lib/env/cardinal'
import { setMediaServerHost } from '../../../../env.cloud'
import { globalActions } from '../../../store/constants/actions'

vi.mock('../../../../env', () => import('../../../../env.cloud'))

const server = { instanceId: 'inst-1', name: 'Basement', connectable: true }
const origin = 'https://basement.test'

const jwtExpiringIn = (secondsFromNow: number): string => {
  const encode = (value: object) => btoa(JSON.stringify(value)).replace(/=+$/, '')
  return `${encode({ alg: 'none' })}.${encode({ exp: Math.floor(Date.now() / 1000) + secondsFromNow })}.sig`
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

// Every row answers directly, and lists its owner and a Guest Account.
const probeDeps: RowProbeDeps = {
  negotiate: async () => ({ kind: 'direct', url: origin, candidates: [], fallbackRelayUrl: null }),
  walk: async () => ({ kind: 'direct', origin, candidate: { kind: 'wan', hostname: 'basement.test', port: 443, url: origin }, attemptedAt: 0 }),
  probe: async () => ({ ok: true, instance: { serverName: 'Basement NAS' } }),
  publicUsers: async () => ({ guest: { localUserId: 'local-guest' }, owner: { localUserId: 'local-1', name: 'Brian' } }),
}

let container: HTMLDivElement
let root: Root
let runtime: CloudGateRuntime
let list: ServerListModel
let panel: WhosWatchingModel | undefined

const Panel = ({ row }: { row: ServerRow }) => {
  panel = useWhosWatching(runtime, row)
  return null
}

const Harness = () => {
  runtime = useCloudGateRuntime({ app: CardinalApp.CINEMA, flow: 'list' })
  list = useServerList(runtime, { probeDeps })
  return list.whosWatchingFor ? <Panel row={list.whosWatchingFor} /> : null
}

const settle = async (times = 4) => {
  for (let i = 0; i < times; i++) {
    await act(async () => undefined)
  }
}

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  store.dispatch({ type: globalActions.RESET })
  setMediaServerHost(null)
  panel = undefined
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('fetch', vi.fn((input: RequestInfo | URL) => {
    const url = String(input)

    if (url.includes('/user/claims')) {
      return Promise.resolve(json([{ claimId: 'c', appId: 'a', appNameSetByUser: server.name, instanceId: server.instanceId }]))
    }

    if (url.includes('/user/server-slots')) {
      return Promise.resolve(json({ used: 1, limit: 1, instanceIds: [server.instanceId] }))
    }

    return new Promise<Response>(() => undefined)
  }))

  setJWT(jwtExpiringIn(600), JWT_TYPE.CLOUD_USER)
  container = document.createElement('div')
  root = createRoot(container)
})

afterEach(() => {
  act(() => root.unmount())
  vi.unstubAllGlobals()
})

describe('useServerList', () => {
  it('lists the account\'s servers and the demo, each with its live check', async () => {
    act(() => root.render(<Provider store={store}><Harness /></Provider>))
    await settle()

    expect(list.sections.mine.state).toBe('listed')
    expect(list.sections.mine.rows[0]).toMatchObject({ name: 'Basement NAS', status: 'reachable', hostedBy: 'Brian', path: 'direct' })
    expect(list.sections.public.rows[0]).toMatchObject({ demo: true, status: 'reachable' })
  })

  it('opens "Who\'s watching" for a server nobody has watched on, with Guest because the server lists it', async () => {
    act(() => root.render(<Provider store={store}><Harness /></Provider>))
    await settle()

    act(() => { list.choose(list.sections.mine.rows[0]) })

    expect(list.whosWatchingFor?.instanceId).toBe('inst-1')
    expect(panel?.publicUsers).toBe('known')
    expect(panel?.candidates.map((candidate) => candidate.kind)).toEqual(['cardinal', 'sign-in', 'guest'])
    expect(runtime.selected).toBeUndefined()

    const signIn = panel!.candidates.find((candidate) => candidate.kind === 'sign-in')!
    let accepted = true
    act(() => { accepted = panel!.signInAs(signIn) })
    expect(accepted).toBe(false)

    act(() => { panel!.signInAs(signIn, { username: 'kid', password: 'pw' }) })
    expect(runtime.selected?.instanceId).toBe('inst-1')
    expect(runtime.identityKind).toBe('local')
    expect(panel?.signingInAs?.kind).toBe('sign-in')
  })

  it('continues as the last user without asking', async () => {
    rememberServerUser(server.instanceId, { kind: 'guest', localUserId: 'local-guest', usedAt: 1 })

    act(() => root.render(<Provider store={store}><Harness /></Provider>))
    await settle()

    act(() => { list.choose(list.sections.mine.rows[0]) })

    expect(list.whosWatchingFor).toBeUndefined()
    expect(runtime.selected?.instanceId).toBe('inst-1')
    expect(runtime.identityKind).toBe('guest')
  })

  it('signs in to the demo in one click', async () => {
    act(() => root.render(<Provider store={store}><Harness /></Provider>))
    await settle()

    act(() => { list.choose(list.sections.public.rows[0]) })

    expect(list.whosWatchingFor).toBeUndefined()
    expect(runtime.selected?.demo).toBe(true)
    expect(runtime.identityKind).toBeUndefined()
  })
})
