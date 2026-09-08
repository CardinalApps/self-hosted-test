import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import * as React from 'react'
import type { ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import type { Root } from 'react-dom/client'
import { Provider } from 'react-redux'

import CloudGate from './CloudGate'
import { recordSessionServer, rememberConnection } from './memory'
import { store } from '../../../store'
import { setJWT, JWT_TYPE } from '../../../lib/auth/jwt'
import { CardinalApp } from '../../../lib/env/cardinal'
import { MEDIA_SERVER_HOST, setMediaServerHost } from '../../../../env.cloud'

/* The gate's own screens are covered by the pure phase and wizard modules. What only a real render
   can show is the ordering the whole change turns on: the app below is mounted, and the origin it
   reads is already set, on the first commit — before any effect, request or await. */

/* React 18.3 exports `act`, the @types/react this workspace pins does not, and the copy in
   react-dom/test-utils warns on every call that it is the wrong one. */
const act = (React as unknown as { act: (scope: () => void | Promise<void>) => Promise<void> }).act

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

const render = (loadingScreen?: ReactNode) => {
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)

  act(() => {
    root.render(
      <Provider store={store}>
        <CloudGate
          app={CardinalApp.MUSIC}
          appName="Cardinal Music"
          cardinalAppId="app-id"
          loadingScreen={loadingScreen}
        >
          {(live) => <div data-origin={live.origin}>{APP_MARKER}</div>}
        </CloudGate>
      </Provider>,
    )
  })
}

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
})
