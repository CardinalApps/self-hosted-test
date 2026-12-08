import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { Provider } from 'react-redux'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { store } from '../../../store'
import { Toasts } from '../../feedback/Toasts'
import { CardinalApp } from '../../../lib/env/cardinal'
import type { CloudGateRuntime } from '../../../components/features/CloudGate/useCloudGateRuntime'
import type { ServerListModel } from '../../../components/features/CloudGate/useServerList'
import type { WhosWatchingModel } from '../../../components/features/CloudGate/useWhosWatching'
import type { SSOLoginModel } from '../../../components/interaction/SSOLogin/useSSOLogin'
import { useCloudGate } from '../../../components/features/CloudGate/context'
import { demoRow, sections, serverRow } from '../ServerList/fixtures'
import { BrandedCloudGate, signInState, useBrandedCloudGate } from './BrandedCloudGate'

// The headless hooks are stood in for: this checks what the container draws from them and what it
// calls on them, which their own tests do not.
const runtime = { current: {} as CloudGateRuntime }
const list = { current: {} as ServerListModel }
const panel = { current: {} as WhosWatchingModel }
const sso = { current: {} as SSOLoginModel }

vi.mock('../../../components/features/CloudGate/useCloudGateRuntime', () => ({ default: () => runtime.current }))
vi.mock('../../../components/features/CloudGate/useServerList', () => ({ default: () => list.current }))
vi.mock('../../../components/features/CloudGate/useWhosWatching', () => ({ default: () => panel.current }))
vi.mock('../../../components/interaction/SSOLogin/useSSOLogin', () => ({ default: () => sso.current }))

const basement = serverRow({ name: 'Basement' })
const connection = { instanceId: basement.instanceId, serverName: 'Basement', origin: 'https://basement.test', kind: 'direct' as const }

beforeEach(() => {
  runtime.current = {
    phase: 'choosing',
    session: 'signed-in',
    cloudAccountName: 'Brian',
    loadServers: vi.fn(),
    switchServer: vi.fn(),
  } as unknown as CloudGateRuntime
  list.current = {
    sections: sections('listed', [basement], demoRow()),
    choose: vi.fn(),
    openWhosWatching: vi.fn(),
    closeWhosWatching: vi.fn(),
    refreshStatuses: vi.fn(),
  }
  panel.current = {
    row: basement,
    candidates: [{ kind: 'cardinal', name: 'Brian', last: false }, { kind: 'sign-in' }],
    publicUsers: 'known',
    signInAs: vi.fn(() => true),
  }
  sso.current = { open: vi.fn(), isOpen: false }
})

afterEach(cleanup)

const gate = (children: React.ReactNode = <p data-testid="the-app" />) => render(
  <Provider store={store}>
    <Toasts>
      <BrandedCloudGate app={CardinalApp.CINEMA} appName="Cardinal Cinema" cardinalAppId="app-id">{children}</BrandedCloudGate>
    </Toasts>
  </Provider>,
)

describe('BrandedCloudGate', () => {
  it('lists the servers, choosing a row through the server list', () => {
    gate()

    fireEvent.click(screen.getByTestId('cloud-gate-server'))
    fireEvent.click(screen.getByTestId('cloud-gate-demo'))

    expect(list.current.choose).toHaveBeenNthCalledWith(1, basement)
    expect(list.current.choose).toHaveBeenNthCalledWith(2, expect.objectContaining({ demo: true }))
    expect(screen.getByTestId('cloud-gate-account')).toBeTruthy()
  })

  it('links to cardinalapps.io in a new tab', () => {
    gate()

    const link = screen.getByTestId('cardinal-site-link') as HTMLAnchorElement
    expect(link.href).toBe('https://cardinalapps.io/')
    expect(link.target).toBe('_blank')
    expect(link.rel).toContain('noreferrer')
  })

  it('opens Who\'s watching from Switch user, and signs in through the panel', () => {
    gate()
    fireEvent.click(screen.getByTestId('cloud-gate-switch-user'))
    expect(list.current.openWhosWatching).toHaveBeenCalledWith(basement)

    cleanup()
    list.current = { ...list.current, whosWatchingFor: basement }
    gate()
    fireEvent.click(screen.getByTestId('whos-watching-cardinal'))

    expect(panel.current.signInAs).toHaveBeenCalledWith({ kind: 'cardinal', name: 'Brian', last: false }, undefined)
  })

  it('asks Cardinal for the servers again, and opens the Cardinal sign-in', () => {
    list.current = { ...list.current, sections: sections('cloud-unreachable') }
    gate()
    fireEvent.click(screen.getByTestId('cloud-gate-cloud-unreachable').querySelector('button')!)
    expect(runtime.current.loadServers).toHaveBeenCalledOnce()

    cleanup()
    list.current = { ...list.current, sections: sections('signed-out') }
    gate()
    fireEvent.click(screen.getByTestId('cloud-gate-sign-in'))
    expect(sso.current.open).toHaveBeenCalledOnce()
  })

  it('shows a loading screen while it reopens the remembered server', () => {
    runtime.current = { ...runtime.current, phase: 'resuming-connection', resume: { name: 'Basement' } } as unknown as CloudGateRuntime
    gate()

    expect(screen.getByTestId('gate-loading')).toBeTruthy()
    expect(screen.queryByTestId('the-app')).toBeNull()
  })

  it('hands the app the connection once it is ready, with Switch server and Switch user', () => {
    runtime.current = { ...runtime.current, phase: 'ready', live: connection } as unknown as CloudGateRuntime
    let controls: ReturnType<typeof useBrandedCloudGate> = null
    let legacy: ReturnType<typeof useCloudGate> = null
    const App = () => {
      controls = useBrandedCloudGate()
      legacy = useCloudGate()
      return <p data-testid="the-app" />
    }
    gate(<App />)

    expect(screen.getByTestId('the-app')).toBeTruthy()
    expect(controls!.connection).toEqual(connection)
    expect(legacy!.connection).toEqual(connection)

    controls!.switchUser()
    expect(runtime.current.switchServer).toHaveBeenCalledOnce()
  })
})

describe('signInState', () => {
  it('reads the popup as the list draws it', () => {
    expect(signInState({ isOpen: true })).toBe('open')
    expect(signInState({ isOpen: false, outcome: 'blocked' })).toBe('blocked')
    expect(signInState({ isOpen: false, outcome: 'failed' })).toBe('failed')
    expect(signInState({ isOpen: false, outcome: 'closed' })).toBe('idle')
    expect(signInState({ isOpen: false, outcome: 'signed-in' })).toBe('idle')
  })
})
