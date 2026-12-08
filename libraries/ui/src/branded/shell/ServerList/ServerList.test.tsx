import type { ReactElement } from 'react'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { Provider } from 'react-redux'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { store } from '../../../store'
import { Toasts } from '../../feedback/Toasts'
import { ServerList } from './ServerList'
import type { ServerListProps } from './ServerList'
import { ServerRow } from './ServerRow'
import { demoRow, sections, serverRow } from './fixtures'
import type { MyServersState } from '../../../components/features/CloudGate/phase'
import { DEMO_HOSTED_BY } from '../../../components/features/CloudGate/serverList'

const renderIn = (ui: ReactElement) => render(<Provider store={store}><Toasts>{ui}</Toasts></Provider>)

const toasts = () => [...document.querySelectorAll<HTMLElement>('[data-slot="toast"]')]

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

  it('tells of Cardinal being unreachable in a toast, and asks again from it or from the section', async () => {
    const props = list({ sections: sections('cloud-unreachable') })

    await waitFor(() => expect(toasts()).toHaveLength(1))
    expect(document.querySelector('[role="alert"]')).toBeNull()
    fireEvent.click(toasts()[0].querySelector('[data-slot="toast-action"]')!)
    fireEvent.click(within(screen.getByTestId('cloud-gate-cloud-unreachable')).getByRole('button'))

    expect(props.onRetryServers).toHaveBeenCalledTimes(2)
  })

  it('raises no toast while the servers are listed', async () => {
    list()
    await waitFor(() => expect(screen.getByTestId('cloud-gate-list')).toBeTruthy())

    expect(toasts()).toHaveLength(0)
  })

  it('notes a blocked Cardinal window quietly under Sign in with Cardinal, which tries again', () => {
    const props = list({ sections: sections('signed-out'), signIn: { state: 'blocked', onSignIn: vi.fn() } })

    expect(screen.getByTestId('cloud-gate-sso-problem')).toBeTruthy()
    expect(document.querySelector('[role="alert"]')).toBeNull()
    fireEvent.click(screen.getByTestId('cloud-gate-sign-in'))

    expect(props.signIn.onSignIn).toHaveBeenCalledOnce()
  })

  it('names no person as a server\'s host, and the demo\'s company as its', () => {
    list()

    for (const row of screen.getAllByTestId('cloud-gate-row')) {
      expect(row.textContent).not.toContain(DEMO_HOSTED_BY)
    }
    expect(screen.getByTestId('cloud-gate-demo-row').textContent).toContain(DEMO_HOSTED_BY)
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

  it('notes a failure quietly on the row, which is chosen again to retry', () => {
    const handlers = row({ connection: 'failed', failure: 'server-offline' })

    expect(screen.getByTestId('cloud-gate-failure').dataset.failure).toBe('server-offline')
    expect(screen.queryByRole('alert')).toBeNull()
    expect(within(screen.getByTestId('cloud-gate-failure')).queryByRole('button')).toBeNull()
    fireEvent.click(screen.getByTestId('cloud-gate-server'))

    expect(handlers.onChoose).toHaveBeenCalledOnce()
  })

  it('leaves Switch user beside a refused sign-in, for someone else', () => {
    const handlers = row({ connection: 'failed', failure: 'sign-in-refused' })

    fireEvent.click(screen.getByTestId('cloud-gate-switch-user'))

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
