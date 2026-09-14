import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import * as React from 'react'
import { createRoot } from 'react-dom/client'
import type { Root } from 'react-dom/client'
import { Provider } from 'react-redux'

import CloudStatusIcon from '../CloudStatusIcon'
import { store } from '../../../../../store'
import { remoteAccessActions } from '../../../../../store/slices/remoteAccess'
import { setMediaServerHost } from '../../../../../../env.cloud'

// The Cardinal-hosted build swaps env.ts for env.cloud.ts through a bundler alias; this is that alias.
vi.mock('../../../../../../env', () => import('../../../../../../env.cloud'))

/* What only a real render can show: the row in the header's Connection Status popout follows the
   env module and the dial walk as they move, without a reload. The pure derivation is covered by
   path.test.ts. */

// React 18.3 exports `act`, the @types/react this workspace pins does not.
const act = (React as unknown as { act: (scope: () => void | Promise<void>) => Promise<void> }).act

const INSTANCE = 'inst-1'
const LAN_ORIGIN = 'https://192-168-2-50.inst-1.connect.cardinalapps.host:24900'
const WAN_ORIGIN = 'https://inst-1.connect.cardinalapps.host:24900'
const RELAY_ORIGIN = 'https://relay.cardinalapps.host/relay/inst-1'

const lanCandidate = { kind: 'lan' as const, hostname: '192-168-2-50.inst-1.connect.cardinalapps.host', port: 24900, url: LAN_ORIGIN }
const wanCandidate = { kind: 'wan' as const, hostname: 'inst-1.connect.cardinalapps.host', port: 24900, url: WAN_ORIGIN }

const directPlan = { kind: 'direct' as const, url: LAN_ORIGIN, candidates: [lanCandidate, wanCandidate], fallbackRelayUrl: RELAY_ORIGIN }

let container: HTMLDivElement
let root: Root

const render = () => {
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)

  act(() => {
    root.render(
      <Provider store={store}>
        <CloudStatusIcon />
      </Provider>,
    )
  })
}

const openPopout = () => act(() => {
  container.querySelector<HTMLButtonElement>('.cloud-status-icon button')!.click()
})

const pathRow = () => container.querySelector('.connection-path')
const pathState = () => pathRow()?.querySelector('[data-status]')?.getAttribute('data-status')
const pathHost = () => pathRow()?.querySelector('.host')?.textContent

// The walk landing somewhere, as useResolvedConnection reports it
const walked = (resolved: Parameters<typeof remoteAccessActions.connectionWalked>[0]['resolved']) => act(() => {
  store.dispatch(remoteAccessActions.connectionWalked({ instanceId: INSTANCE, resolved }))
})

beforeEach(() => {
  setMediaServerHost(null)
  store.dispatch(remoteAccessActions.connectionInvalidated({ instanceId: INSTANCE }))
  store.dispatch(remoteAccessActions.connectionResolved({ instanceId: INSTANCE, plan: directPlan }))
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
  vi.unstubAllGlobals()
})

describe('ConnectionPath', () => {
  it('shows nothing until the app is pointed at a server', async () => {
    render()
    await openPopout()

    expect(pathRow()).toBeNull()
  })

  // A resumed visit runs on last time's origin; the env module knows it was direct but not which kind
  it('stands the plain status line in until a path is known, then gives it the row', async () => {
    render()
    await openPopout()

    expect(container.querySelector('[data-service="media-server"] .realtime')).not.toBeNull()
    expect(pathRow()).toBeNull()

    await act(async () => { setMediaServerHost(RELAY_ORIGIN, 'relay') })

    expect(container.querySelector('[data-service="media-server"] .realtime')).toBeNull()
    expect(pathState()).toBe('relay')
  })

  it('lists the cloud account above the Media Server', async () => {
    render()
    await openPopout()

    const services = [...container.querySelectorAll('.current-status .server')].map((el) => el.getAttribute('data-service'))
    expect(services).toEqual(['cloud', 'media-server'])
  })

  it('says direct on a resumed visit, then refines to LAN once the walk answers', async () => {
    setMediaServerHost(LAN_ORIGIN, 'direct')

    render()
    await openPopout()

    expect(pathState()).toBe('direct')
    expect(pathHost()).toBe('192-168-2-50.inst-1.connect.cardinalapps.host:24900')

    await walked({ kind: 'direct', origin: LAN_ORIGIN, candidate: lanCandidate, attemptedAt: Date.now() })

    expect(pathState()).toBe('lan')
    expect(pathHost()).toBe('192-168-2-50.inst-1.connect.cardinalapps.host:24900')
  })

  it('says relay with the relay host on a relayed connection', async () => {
    setMediaServerHost(RELAY_ORIGIN, 'relay')

    render()
    await openPopout()

    expect(pathState()).toBe('relay')
    expect(pathHost()).toBe('relay.cardinalapps.host')
  })

  /* The retry timer's walk finds a direct path before the gate has proven it and moved the app
     over; the row must not get ahead of the requests, which are still going through the relay. */
  it('flips from relay to WAN only once the app has moved over, and back when it falls back', async () => {
    setMediaServerHost(RELAY_ORIGIN, 'relay')

    render()
    await openPopout()
    await walked({ kind: 'relay', origin: RELAY_ORIGIN, attemptedAt: Date.now() })

    expect(pathState()).toBe('relay')

    await walked({ kind: 'direct', origin: WAN_ORIGIN, candidate: wanCandidate, attemptedAt: Date.now() })

    expect(pathState()).toBe('relay')

    await act(() => setMediaServerHost(WAN_ORIGIN, 'direct'))

    expect(pathState()).toBe('wan')
    expect(pathHost()).toBe('inst-1.connect.cardinalapps.host:24900')

    await act(() => setMediaServerHost(RELAY_ORIGIN, 'relay'))

    expect(pathState()).toBe('relay')
    expect(pathHost()).toBe('relay.cardinalapps.host')
  })

  it('goes away when the app is pointed at no server', async () => {
    setMediaServerHost(LAN_ORIGIN, 'direct')

    render()
    await openPopout()

    expect(pathRow()).not.toBeNull()

    await act(() => setMediaServerHost(null))

    expect(pathRow()).toBeNull()
  })
})
