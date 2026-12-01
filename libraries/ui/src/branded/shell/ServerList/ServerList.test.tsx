import type { ReactElement } from 'react'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { Provider } from 'react-redux'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { store } from '../../../store'
import { ServerList } from './ServerList'
import type { ServerListProps } from './ServerList'
import { ServerRow } from './ServerRow'
import { demoRow, sections, serverRow } from './fixtures'
import type { MyServersState } from '../../../components/features/CloudGate/phase'

const renderIn = (ui: ReactElement) => render(<Provider store={store}>{ui}</Provider>)

const list = (overrides: Partial<ServerListProps> = {}) => {
  const props: ServerListProps = {
    sections: sections('listed'),
    signIn: { state: 'idle', onSignIn: vi.fn() },
    onChoose: vi.fn(),
    onSwitchUser: vi.fn(),
    canSwitchUser: (row) => !row.demo,
    onRetryServers: vi.fn(),
    ...overrides,
  }
  renderIn(<ServerList {...props} />)
  return props
}

afterEach(cleanup)

describe('ServerList', () => {
  it.each<[MyServersState, string]>([
    ['bootstrapping', 'cloud-gate-mine-loading'],
    ['loading', 'cloud-gate-mine-loading'],
    ['signed-out', 'cloud-gate-signed-out'],
    ['cloud-unreachable', 'cloud-gate-cloud-unreachable'],
    ['empty', 'cloud-gate-no-servers'],
  ])('draws My servers %s as a state of the section, with the demo still listed', (state, testId) => {
    list({ sections: sections(state) })

    expect(screen.getByTestId(testId)).toBeTruthy()
    expect(within(screen.getByTestId('cloud-gate-mine')).queryAllByTestId('cloud-gate-row')).toHaveLength(0)
    expect(screen.getByTestId('cloud-gate-demo')).toBeTruthy()
  })

  it('lists the account\'s servers under My servers and the demo under Public', () => {
    list()

    expect(within(screen.getByTestId('cloud-gate-mine')).getAllByTestId('cloud-gate-row')).toHaveLength(4)
    expect(within(screen.getByTestId('cloud-gate-public')).getAllByTestId('cloud-gate-demo-row')).toHaveLength(1)
  })

  it('has no Public section in an app the demo has nothing for', () => {
    list({ sections: sections('signed-out', [], null) })

    expect(screen.queryByTestId('cloud-gate-public')).toBeNull()
  })

  it('asks Cardinal for the servers again from the unreachable state', () => {
    const props = list({ sections: sections('cloud-unreachable') })

    fireEvent.click(within(screen.getByTestId('cloud-gate-cloud-unreachable')).getByRole('button'))

    expect(props.onRetryServers).toHaveBeenCalledOnce()
  })

  it('signs in with Cardinal from the signed-out state, and offers a retry when the window was blocked', () => {
    const props = list({ sections: sections('signed-out'), signIn: { state: 'blocked', onSignIn: vi.fn() } })

    fireEvent.click(screen.getByTestId('cloud-gate-sign-in'))
    fireEvent.click(within(screen.getByTestId('cloud-gate-sso-problem')).getByRole('button'))

    expect(props.signIn.onSignIn).toHaveBeenCalledTimes(2)
  })
})

describe('ServerRow', () => {
  const row = (overrides: Parameters<typeof serverRow>[0], handlers = { onChoose: vi.fn(), onSwitchUser: vi.fn() }) => {
    renderIn(<ul><ServerRow row={serverRow(overrides)} {...handlers} /></ul>)
    return handlers
  }

  it('opens the server when the row is chosen, and Who\'s watching from Switch user', () => {
    const handlers = row({ name: 'Basement' })

    fireEvent.click(screen.getByTestId('cloud-gate-server'))
    fireEvent.click(screen.getByTestId('cloud-gate-switch-user'))

    expect(handlers.onChoose).toHaveBeenCalledOnce()
    expect(handlers.onSwitchUser).toHaveBeenCalledOnce()
  })

  it('marks the current server', () => {
    row({ current: true })

    expect(screen.getByTestId('cloud-gate-row-current')).toBeTruthy()
  })

  it('says it is connecting on the row, and holds Switch user meanwhile', () => {
    row({ connection: 'signing-in' })

    expect(screen.getByTestId('cloud-gate-row').getAttribute('aria-busy')).toBe('true')
    expect(within(screen.getByTestId('cloud-gate-row-status')).getByRole('status')).toBeTruthy()
    expect((screen.getByTestId('cloud-gate-switch-user') as HTMLButtonElement).disabled).toBe(true)
  })

  it('draws a failure on the row, whose retry chooses the row again', () => {
    const handlers = row({ connection: 'failed', failure: 'server-offline' })

    expect(screen.getByTestId('cloud-gate-failure').dataset.failure).toBe('server-offline')
    fireEvent.click(screen.getByTestId('cloud-gate-retry'))

    expect(handlers.onChoose).toHaveBeenCalledOnce()
  })

  it('offers someone else after a refused sign-in', () => {
    const handlers = row({ connection: 'failed', failure: 'sign-in-refused' })

    fireEvent.click(within(screen.getByTestId('cloud-gate-failure')).getAllByRole('button')[0])

    expect(handlers.onSwitchUser).toHaveBeenCalledOnce()
  })

  it('gives the demo no Switch user', () => {
    renderIn(<ul><ServerRow row={demoRow()} onChoose={vi.fn()} /></ul>)

    expect(screen.queryByTestId('cloud-gate-switch-user')).toBeNull()
    expect(screen.getByTestId('cloud-gate-demo')).toBeTruthy()
  })

  it('names a server that has no name', () => {
    row({ name: '   ' })

    expect(screen.getByTestId('cloud-gate-row-name').textContent).not.toBe('')
  })
})
