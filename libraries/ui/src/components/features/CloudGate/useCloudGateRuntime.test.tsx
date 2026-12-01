import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import type { Root } from 'react-dom/client'
import { Provider } from 'react-redux'

import useCloudGateRuntime from './useCloudGateRuntime'
import type { CloudGateFlow, CloudGateRuntime } from './useCloudGateRuntime'
import { recallServerUsers, rememberConnection, rememberServerUser } from './memory'
import { store } from '../../../store'
import { setJWT, JWT_TYPE } from '../../../lib/auth/jwt'
import { CardinalApp } from '../../../lib/env/cardinal'
import { MEDIA_SERVER_HOST, setMediaServerHost } from '../../../../env.cloud'
import { remoteAccessActions } from '../../../store/slices/remoteAccess'
import { globalActions } from '../../../store/constants/actions'

vi.mock('../../../../env', () => import('../../../../env.cloud'))

/* The legacy wizard's behaviour is CloudGate.test's. These cover what only the list flow does: who
   it opens unasked, and signing in as someone other than the Cardinal account. */

const server = { instanceId: 'inst-1', name: 'Basement', connectable: true }
const origin = 'https://basement.test'

const jwtExpiringIn = (secondsFromNow: number): string => {
  const encode = (value: object) => btoa(JSON.stringify(value)).replace(/=+$/, '')
  return `${encode({ alg: 'none' })}.${encode({ exp: Math.floor(Date.now() / 1000) + secondsFromNow })}.sig`
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

type Answers = { login?: (body: Record<string, unknown>) => Response }

// One account with one server, which answers its probe and whatever sign-in the test decides.
const serverFetch = ({ login = () => json({ user: { userId: 'local-1' }, JWT: jwtExpiringIn(900), scope: 'local' }, 201) }: Answers = {}) =>
  vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input)

    if (url.includes('/user/claims')) {
      return Promise.resolve(json([{ claimId: 'c', appId: 'a', appNameSetByUser: server.name, instanceId: server.instanceId }]))
    }

    if (url.includes('/user/server-slots')) {
      return Promise.resolve(json({ used: 1, limit: 1, instanceIds: [server.instanceId] }))
    }

    if (url === `${origin}/api/v1/instance`) {
      return Promise.resolve(json({ instanceId: server.instanceId }))
    }

    if (url === `${origin}/api/v1/auth/login`) {
      return Promise.resolve(login(JSON.parse(String(init?.body ?? '{}'))))
    }

    return new Promise<Response>(() => undefined)
  })

let container: HTMLDivElement
let root: Root
let runtime: CloudGateRuntime

const Harness = ({ flow }: { flow: CloudGateFlow }) => {
  runtime = useCloudGateRuntime({ app: CardinalApp.CINEMA, flow })
  return null
}

const render = (flow: CloudGateFlow = 'list') => {
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
  act(() => root.render(<Provider store={store}><Harness flow={flow} /></Provider>))
}

const settle = async (times = 3) => {
  for (let i = 0; i < times; i++) {
    await act(async () => undefined)
  }
}

// The dial walk answering with a direct origin, as the matchmaker and the candidate probes would.
const walkAnswers = () => act(async () => {
  store.dispatch(remoteAccessActions.connectionRequested({ instanceId: server.instanceId }))
  store.dispatch(remoteAccessActions.connectionWalked({
    instanceId: server.instanceId,
    resolved: {
      kind: 'direct',
      origin,
      candidate: { kind: 'wan', hostname: 'basement.test', port: 443, protocol: 'https', url: origin },
      attemptedAt: Date.now(),
    } as never,
  }))
})

const requests = (path: string) => vi.mocked(fetch).mock.calls.filter(([input]) => String(input) === `${origin}${path}`)
const loginBodies = () => requests('/api/v1/auth/login').map(([, init]) => JSON.parse(String(init?.body)))

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  store.dispatch({ type: globalActions.RESET })
  setMediaServerHost(null)
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('fetch', serverFetch())
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
  vi.unstubAllGlobals()
})

describe('useCloudGateRuntime, on the list', () => {
  // The list always shows unless there is a remembered server; the wizard skips it for one server
  it('does not open the account\'s only server unasked, where the wizard does', async () => {
    setJWT(jwtExpiringIn(600), JWT_TYPE.CLOUD_USER)

    render('list')
    await settle()
    expect(runtime.serversState).toBe('loaded')
    expect(runtime.selected).toBeUndefined()
    expect(runtime.phase).toBe('choosing')

    act(() => root.unmount())
    container.remove()

    render('wizard')
    await settle()
    expect(runtime.selected?.instanceId).toBe(server.instanceId)
  })

  it('signs in as a typed local account, keeps the cloud token off the sign-in, and remembers who', async () => {
    setJWT(jwtExpiringIn(600), JWT_TYPE.CLOUD_USER)

    render()
    await settle()
    act(() => runtime.connect(server, { kind: 'local', username: 'kid', password: 'pw' }))
    await walkAnswers()
    await settle()

    expect(loginBodies()).toEqual([{ username: 'kid', password: 'pw' }])
    expect(runtime.phase).toBe('ready')
    expect(MEDIA_SERVER_HOST).toBe(origin)
    expect(recallServerUsers(server.instanceId)).toEqual([
      expect.objectContaining({ kind: 'local', localUserId: 'local-1', username: 'kid' }),
    ])
    expect(localStorage.getItem('@cardinal/cloud_gate_server_users')).not.toContain('pw')
  })

  // The panel stays up with the refusal, and the next pick goes to the server already answering
  it('keeps the dial after a refused sign-in and tries the next identity on it', async () => {
    setJWT(jwtExpiringIn(600), JWT_TYPE.CLOUD_USER)
    vi.stubGlobal('fetch', serverFetch({
      login: (body) => body.username
        ? json({ message: 'Wrong password.', statusCode: 401 }, 401)
        : json({ user: { userId: 'local-guest', designation: 'guest_account' }, JWT: jwtExpiringIn(900), scope: 'local' }, 201),
    }))
    vi.spyOn(console, 'error').mockImplementation(() => undefined)

    render()
    await settle()
    act(() => runtime.connect(server, { kind: 'local', username: 'kid', password: 'wrong' }))
    await walkAnswers()
    await settle()

    expect(runtime.failure).toBe('connect-error')
    expect(runtime.phase).toBe('choosing')
    // The list reports it itself
    expect(store.getState().toast.queue ?? []).toHaveLength(0)

    act(() => runtime.connect(server, { kind: 'guest', localUserId: 'local-guest' }))
    await settle()

    expect(runtime.failure).toBeUndefined()
    expect(runtime.phase).toBe('ready')
    expect(requests('/api/v1/instance')).toHaveLength(1)
    expect(loginBodies()).toEqual([{ username: 'kid', password: 'wrong' }, { userId: 'local-guest' }])
    expect(recallServerUsers(server.instanceId)[0]).toMatchObject({ kind: 'guest', localUserId: 'local-guest' })
  })

  it('reopens the remembered connection as whoever watched there last', async () => {
    setJWT(jwtExpiringIn(600), JWT_TYPE.CLOUD_USER)
    rememberConnection({ ...server, origin, kind: 'direct' })
    rememberServerUser(server.instanceId, { kind: 'guest', localUserId: 'local-guest', usedAt: 1 })

    render()
    expect(runtime.phase).toBe('resuming-connection')
    expect(MEDIA_SERVER_HOST).toBe(origin)
    await settle()

    expect(loginBodies()).toEqual([{ userId: 'local-guest' }])
    expect(runtime.phase).toBe('ready')
  })

  // Nobody can type a password into a screen that never showed
  it('shows the list instead when the last one there needs a password', async () => {
    setJWT(jwtExpiringIn(600), JWT_TYPE.CLOUD_USER)
    rememberConnection({ ...server, origin, kind: 'direct' })
    rememberServerUser(server.instanceId, { kind: 'local', localUserId: 'local-9', username: 'kid', usedAt: 1 })

    render()

    expect(runtime.phase).toBe('choosing')
    expect(MEDIA_SERVER_HOST).toBeNull()
    await settle()
    expect(runtime.selected).toBeUndefined()
  })

  it('marks the server the visitor just left as current', async () => {
    setJWT(jwtExpiringIn(600), JWT_TYPE.CLOUD_USER)

    render()
    await settle()
    act(() => runtime.connect(server, { kind: 'cardinal' }))
    await walkAnswers()
    await settle()
    expect(runtime.currentInstanceId).toBe(server.instanceId)

    act(() => runtime.switchServer())
    await settle()

    expect(runtime.phase).toBe('choosing')
    expect(runtime.selected).toBeUndefined()
    expect(runtime.currentInstanceId).toBe(server.instanceId)
  })
})
