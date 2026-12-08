import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { StrictMode, act } from 'react'
import type { ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import type { Root } from 'react-dom/client'
import { Provider } from 'react-redux'

import { DEMO_MEDIA_SERVER } from '@cardinalapps/topology/src/media-server/demo'
import { CLOUD_TOKEN_HEADER } from '@cardinalapps/topology/src/media-server/edge/mediaServerAPI'

import CloudGate from './CloudGate'
import { useCloudGate } from './context'
import { DEMO_INSTANCE_ID, demoConnection } from './demo'
import { recallConnection, recordSessionServer, rememberConnection } from './memory'
import { heldSessionCredentials } from '../../../lib/mediaServer/sessionCredentials'
import { store } from '../../../store'
import { getJWT, setJWT, JWT_TYPE } from '../../../lib/auth/jwt'
import { CardinalApp } from '../../../lib/env/cardinal'
import { MEDIA_SERVER_HOST, setMediaServerHost } from '../../../../env.cloud'
import { remoteAccessActions } from '../../../store/slices/remoteAccess'
import { toastActions } from '../../../store/slices/toast'

// The Cardinal-hosted build swaps env.ts for env.cloud.ts through a bundler alias; this is that alias.
vi.mock('../../../../env', () => import('../../../../env.cloud'))

/* The gate's own screens are covered by the pure phase and wizard modules. What only a real render
   can show is the ordering the whole change turns on: the app below is mounted, and the origin it
   reads is already set, on the first commit — before any effect, request or await. */

const APP_MARKER = 'the-app-is-mounted'

// An unsigned JWT whose exp is `secondsFromNow` away; only the payload is read
const jwtExpiringIn = (secondsFromNow: number): string => {
  const encode = (value: object) => btoa(JSON.stringify(value)).replace(/=+$/, '')
  return `${encode({ alg: 'none' })}.${encode({ exp: Math.floor(Date.now() / 1000) + secondsFromNow })}.sig`
}

const connection = {
  instanceId: 'inst-1',
  name: 'Basement',
  origin: 'https://basement.test',
  kind: 'direct' as const,
}

let container: HTMLDivElement
let root: Root

// Reaches the gate's controls from inside the app, as the user menu does.
const SwitchServer = () => {
  const gate = useCloudGate()
  return <button data-testid="switch-server" onClick={gate?.switchServer}>switch</button>
}

const render = (loadingScreen?: ReactNode, { strict = false, app = CardinalApp.MUSIC } = {}) => {
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)

  const gate = (
    <Provider store={store}>
      <CloudGate
        app={app}
        appName="Cardinal App"
        cardinalAppId="app-id"
        loadingScreen={loadingScreen}
      >
        {(live) => <div data-origin={live.origin} data-demo={String(Boolean(live.demo))}>{APP_MARKER}<SwitchServer /></div>}
      </CloudGate>
    </Provider>
  )

  act(() => {
    root.render(strict ? <StrictMode>{gate}</StrictMode> : gate)
  })
}

const json = (body: object, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

// The demo answering its probe and its sign-in, and nothing else answering at all.
const demoFetch = (login: () => Promise<Response> = () => Promise.resolve(json({ user: { userId: 'everyone' }, JWT: jwtExpiringIn(900), scope: 'local' }, 201))) =>
  vi.fn((input: RequestInfo | URL) => {
    const url = String(input)

    if (url === `${DEMO_MEDIA_SERVER.origin}/api/v1/instance`) {
      return Promise.resolve(json({ instanceId: 'demo-instance' }))
    }

    if (url === `${DEMO_MEDIA_SERVER.origin}/api/v1/auth/login`) {
      return login()
    }

    if (url.includes('/auth/refresh')) {
      return Promise.resolve(json({ message: 'Missing refresh token.' }, 401))
    }

    return new Promise<Response>(() => undefined)
  })

const click = (selector: string) => act(async () => {
  (container.querySelector(selector) as HTMLElement).click()
})

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  setMediaServerHost(null)
  // Nothing in these tests is allowed to reach the network; a request that escapes hangs rather than lies.
  vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>(() => undefined)))
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  // jsdom has no media queries, and the branded shell asks for one on the way to the gate's screens.
  vi.stubGlobal('matchMedia', () => ({
    matches: false,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }))
})

// Lets the silent bootstrap the gate always starts land, so its state update is not left loose.
const settle = () => act(async () => undefined)

afterEach(() => {
  act(() => root.unmount())
  container.remove()
  vi.unstubAllGlobals()
})

/* First, and with a fetch that answers the cloud refresh: the bootstrap's refresh is shared module
   state, and one left hanging by a test below would hold every later landing at "resuming". */
describe('CloudGate, on the demo', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', demoFetch())
  })

  const landed = async () => {
    await settle()
    await settle()
  }

  const demoRequests = () => vi.mocked(fetch).mock.calls
    .filter(([input]) => String(input).startsWith(DEMO_MEDIA_SERVER.origin))

  it('offers the demo on the landing in the apps it serves, and not in Music', async () => {
    render(undefined, { app: CardinalApp.CINEMA })
    await landed()
    expect(container.querySelector('[data-testid="cloud-gate-demo"]')).not.toBeNull()

    act(() => root.unmount())
    container.remove()

    render(undefined, { app: CardinalApp.MUSIC })
    await landed()
    expect(container.querySelector('.cloud-gate-landing')).not.toBeNull()
    expect(container.querySelector('[data-testid="cloud-gate-demo"]')).toBeNull()
  })

  it('signs a visitor in to the demo with its public account and hands the app over', async () => {
    render(undefined, { app: CardinalApp.PHOTOS })
    await landed()
    await click('[data-testid="cloud-gate-demo"]')
    await landed()

    expect(container.textContent).toContain(APP_MARKER)
    expect(container.querySelector('[data-demo]')?.getAttribute('data-demo')).toBe('true')
    expect(MEDIA_SERVER_HOST).toBe(DEMO_MEDIA_SERVER.origin)

    const login = demoRequests().find(([input]) => String(input).endsWith('/api/v1/auth/login'))
    expect(JSON.parse(String(login?.[1]?.body))).toEqual({ username: 'everyone', password: 'demo' })

    expect(recallConnection()).toEqual(demoConnection('Cardinal Demo'))
    expect(localStorage.getItem('@cardinal/media_server_user_tolkien_instance')).toBe(DEMO_INSTANCE_ID)
    expect(heldSessionCredentials()).toEqual(DEMO_MEDIA_SERVER.credentials)
  })

  // A cloud token in storage belongs to the visitor's own account, and the demo is anyone's server
  it('never sends the demo a cloud token, even one sitting in storage', async () => {
    render(undefined, { app: CardinalApp.CINEMA })
    await landed()
    setJWT(jwtExpiringIn(600), JWT_TYPE.CLOUD_USER)
    await click('[data-testid="cloud-gate-demo"]')
    await landed()

    expect(demoRequests().length).toBeGreaterThanOrEqual(2)
    for (const [, init] of demoRequests()) {
      expect(new Headers(init?.headers).has(CLOUD_TOKEN_HEADER)).toBe(false)
      expect(String(init?.body ?? '')).not.toContain('cardinalJWT')
    }
  })

  it('reports a refused demo sign-in on the landing, with the way back', async () => {
    vi.stubGlobal('fetch', demoFetch(() => Promise.resolve(json({ message: 'No.', statusCode: 403 }, 403))))

    render(undefined, { app: CardinalApp.CINEMA })
    await landed()
    await click('[data-testid="cloud-gate-demo"]')
    await landed()

    expect(container.textContent).not.toContain(APP_MARKER)
    expect(container.querySelector('[data-testid="cloud-gate-demo-status"] [data-testid="cloud-gate-message"]')).not.toBeNull()
    // The gate's own message is the report; the login thunk's toast would say it twice
    expect(store.getState().toast.queue ?? []).toHaveLength(0)

    await click('[data-testid="cloud-gate-demo-status"] button')

    expect(container.querySelector('[data-testid="cloud-gate-demo"]')).not.toBeNull()
    expect(heldSessionCredentials()).toBeNull()

    await act(async () => {
      store.dispatch(toastActions.flushQueue())
    })
  })

  it('brings a returning visitor straight back into the demo, without a Cardinal account', async () => {
    rememberConnection(demoConnection('Cardinal Demo'))
    recordSessionServer(DEMO_INSTANCE_ID)
    setJWT(jwtExpiringIn(600), JWT_TYPE.MEDIA_SERVER_USER)

    render(undefined, { app: CardinalApp.CINEMA })

    expect(container.textContent).toContain(APP_MARKER)
    expect(MEDIA_SERVER_HOST).toBe(DEMO_MEDIA_SERVER.origin)
    expect(heldSessionCredentials()).toEqual(DEMO_MEDIA_SERVER.credentials)

    await landed()
  })

  it('does not bring a visitor back into the demo in Music', async () => {
    rememberConnection(demoConnection('Cardinal Demo'))
    recordSessionServer(DEMO_INSTANCE_ID)
    setJWT(jwtExpiringIn(600), JWT_TYPE.MEDIA_SERVER_USER)

    render()

    expect(container.textContent).not.toContain(APP_MARKER)
    expect(MEDIA_SERVER_HOST).toBeNull()

    await settle()
  })

  it('leaves the demo for the landing from inside the app', async () => {
    render(undefined, { app: CardinalApp.CINEMA })
    await landed()
    await click('[data-testid="cloud-gate-demo"]')
    await landed()
    await click('[data-testid="switch-server"]')
    await landed()

    expect(container.textContent).not.toContain(APP_MARKER)
    expect(container.querySelector('[data-testid="cloud-gate-demo"]')).not.toBeNull()
    expect(MEDIA_SERVER_HOST).toBeNull()
    expect(recallConnection()).toBeNull()
    expect(getJWT(JWT_TYPE.MEDIA_SERVER_USER)).toBeFalsy()
    expect(heldSessionCredentials()).toBeNull()
  })
})

describe('CloudGate', () => {
  it('mounts the app on the remembered connection before it has asked anything', async () => {
    rememberConnection(connection)
    recordSessionServer(connection.instanceId)
    setJWT(jwtExpiringIn(600), JWT_TYPE.MEDIA_SERVER_USER)
    setJWT(jwtExpiringIn(600), JWT_TYPE.CLOUD_USER)

    render()

    expect(container.textContent).toContain(APP_MARKER)
    expect(container.querySelector('[data-origin]')?.getAttribute('data-origin')).toBe(connection.origin)
    // The app below reads this as it mounts, so it has to be set by the time the first commit lands.
    expect(MEDIA_SERVER_HOST).toBe(connection.origin)

    await settle()
  })

  it('has nothing to resume on a first-ever visit', async () => {
    render()

    expect(container.textContent).not.toContain(APP_MARKER)
    expect(MEDIA_SERVER_HOST).toBeNull()

    await settle()
  })

  // Signing out of the cloud account is exactly the case that must not land back in the app
  it('does not resume without a cloud token, however live the rest of the memory is', async () => {
    rememberConnection(connection)
    recordSessionServer(connection.instanceId)
    setJWT(jwtExpiringIn(600), JWT_TYPE.MEDIA_SERVER_USER)

    render()

    expect(container.textContent).not.toContain(APP_MARKER)
    expect(MEDIA_SERVER_HOST).toBeNull()

    await settle()
  })

  /* A stored token the auth server refuses, and a refresh it refuses too, is a session that has
     ended (the 401 handler drops the token). The gate has to move to sign-in, not report the cloud
     down and offer a retry that can only fail the same way. */
  it('returns to sign-in when the server list is refused and the token cannot be renewed', async () => {
    setJWT(jwtExpiringIn(600), JWT_TYPE.CLOUD_USER)

    const json = (body: object, status = 200) =>
      new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

    vi.stubGlobal('fetch', vi.fn((input: RequestInfo | URL) => {
      const url = String(input)

      if (url.includes('/user/claims') || url.includes('/user/server-slots') || url.includes('/user')) {
        return Promise.resolve(json({ message: 'Unauthorized' }, 401))
      }

      if (url.includes('/auth/refresh')) {
        return Promise.resolve(json({ message: 'Missing refresh token.' }, 401))
      }

      return new Promise<Response>(() => undefined)
    }))

    render()
    await settle()
    await settle()
    await settle()

    expect(getJWT(JWT_TYPE.CLOUD_USER)).toBeFalsy()
    expect(container.querySelector('[data-testid="cloud-gate-message"][data-tone="danger"]')).toBeNull()
    expect(container.querySelector('.cloud-gate-landing')).not.toBeNull()
  })

  // Store-backed toasts have no Toaster while the app is unmounted; the gate has to carry them itself
  it('shows queued toasts on its own screens', async () => {
    const json = (body: object, status = 200) =>
      new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

    vi.stubGlobal('fetch', vi.fn((input: RequestInfo | URL) => {
      const url = String(input)

      if (url.includes('/auth/refresh')) {
        return Promise.resolve(json({ message: 'Missing refresh token.' }, 401))
      }

      return new Promise<Response>(() => undefined)
    }))

    render()
    await settle()
    await settle()

    await act(async () => {
      store.dispatch(toastActions.addToQueue({ type: 'danger', title: 'refused', body: '<p>refused</p>' }))
    })

    expect(container.querySelector('.cloud-gate-landing')).not.toBeNull()
    expect(container.querySelectorAll('.cloud-gate .single-toast').length).toBe(1)

    await act(async () => {
      store.dispatch(toastActions.flushQueue())
    })
  })

  /* No session to hand the app, so the gate holds the screen while it reopens the remembered
     origin. Blank unless the app fills the slot, which is the decision, not an oversight. */
  it('renders nothing while it reopens a remembered connection', async () => {
    rememberConnection(connection)
    setJWT(jwtExpiringIn(600), JWT_TYPE.CLOUD_USER)

    render()

    expect(container.textContent).toBe('')
    expect(MEDIA_SERVER_HOST).toBe(connection.origin)

    await settle()
  })

  it('renders the loading slot there instead when it is given one', async () => {
    rememberConnection(connection)
    setJWT(jwtExpiringIn(600), JWT_TYPE.CLOUD_USER)

    render(<span>reopening</span>)

    expect(container.textContent).toBe('reopening')

    await settle()
  })

  /* The dial walk runs behind the resume and routinely answers while the resume's sign-in is still
     in flight. A sign-in that lands on the origin the app is still pointed at is the session,
     whichever of the two got there first; dropping it leaves a working token in storage behind a
     screen that never changes. */
  it('hands the app over when the walk answers while the resume sign-in is in flight', async () => {
    rememberConnection(connection)
    setJWT(jwtExpiringIn(600), JWT_TYPE.CLOUD_USER)

    let finishLogin: (response: Response) => void = () => undefined
    const json = (body: object, status = 200) =>
      new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

    vi.stubGlobal('fetch', vi.fn((input: RequestInfo | URL) => {
      const url = String(input)

      if (url.includes('/api/v1/instance')) {
        return Promise.resolve(json({ instanceId: connection.instanceId }))
      }

      if (url.includes('/api/v1/auth/login')) {
        return new Promise<Response>((resolve) => { finishLogin = resolve })
      }

      return new Promise<Response>(() => undefined)
    }))

    render()
    await settle()
    await settle()

    expect(vi.mocked(fetch).mock.calls.some(([input]) => String(input).includes('/api/v1/auth/login'))).toBe(true)

    // The walk lands on the same origin the resume already dialled
    await act(async () => {
      store.dispatch(remoteAccessActions.connectionRequested({ instanceId: connection.instanceId }))
      store.dispatch(remoteAccessActions.connectionWalked({
        instanceId: connection.instanceId,
        resolved: {
          kind: 'direct',
          origin: connection.origin,
          candidate: { kind: 'lan', hostname: 'basement.test', port: 443, protocol: 'https', url: connection.origin },
          attemptedAt: Date.now(),
        } as never,
      }))
    })

    expect(container.textContent).toBe('')

    await act(async () => {
      finishLogin(json({ user: { userId: 'u1' }, JWT: jwtExpiringIn(900), scope: 'local' }, 201))
    })
    await settle()

    expect(container.textContent).toContain(APP_MARKER)
    expect(localStorage.getItem('@cardinal/media_server_user_tolkien_instance')).toBe(connection.instanceId)
  })

  // StrictMode unmounts and remounts every effect once; the dial that survives that has to be the one that hands over.
  it('hands the app over on a remembered connection under StrictMode', async () => {
    rememberConnection(connection)
    setJWT(jwtExpiringIn(600), JWT_TYPE.CLOUD_USER)

    const json = (body: object, status = 200) =>
      new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

    vi.stubGlobal('fetch', vi.fn((input: RequestInfo | URL) => {
      const url = String(input)

      if (url.includes('/api/v1/instance')) {
        return Promise.resolve(json({ instanceId: connection.instanceId }))
      }

      if (url.includes('/api/v1/auth/login')) {
        return Promise.resolve(json({ user: { userId: 'u1' }, JWT: jwtExpiringIn(900), scope: 'local' }, 201))
      }

      return new Promise<Response>(() => undefined)
    }))

    render(undefined, { strict: true })
    await settle()
    await settle()
    await settle()

    expect(container.textContent).toContain(APP_MARKER)
    expect(localStorage.getItem('@cardinal/media_server_user_tolkien_instance')).toBe(connection.instanceId)
  })

  it('drops a sign-in that lands after the gate has unmounted', async () => {
    rememberConnection(connection)
    setJWT(jwtExpiringIn(600), JWT_TYPE.CLOUD_USER)

    let finishLogin: (response: Response) => void = () => undefined
    const json = (body: object, status = 200) =>
      new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

    vi.stubGlobal('fetch', vi.fn((input: RequestInfo | URL) => {
      const url = String(input)

      if (url.includes('/api/v1/instance')) {
        return Promise.resolve(json({ instanceId: connection.instanceId }))
      }

      if (url.includes('/api/v1/auth/login')) {
        return new Promise<Response>((resolve) => { finishLogin = resolve })
      }

      return new Promise<Response>(() => undefined)
    }))

    render(undefined, { strict: true })
    await settle()
    await settle()

    act(() => root.unmount())

    await act(async () => {
      finishLogin(json({ user: { userId: 'u1' }, JWT: jwtExpiringIn(900), scope: 'local' }, 201))
    })
    await settle()

    expect(localStorage.getItem('@cardinal/media_server_user_tolkien_instance')).toBeNull()
  })
})
