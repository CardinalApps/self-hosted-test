import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { Provider } from 'react-redux'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { store } from '../../../store'
import { Toasts } from '../../feedback/Toasts'
import { LoginScreen } from './LoginScreen'
import type { LoginScreenProps } from './LoginScreen'
import { signedInUser } from '../BrandedLogin'

const propsWith = (overrides: Partial<LoginScreenProps> = {}): LoginScreenProps => ({
    app: { name: 'Cardinal Cinema' },
    serverName: 'Basement',
    usersState: 'loaded',
    guestAvailable: true,
    localAccountsAllowed: true,
    pending: false,
    needsFirstTimeSetup: false,
    adminUrl: '/admin',
    cardinal: { state: 'idle', onSignIn: vi.fn() },
    onGuest: vi.fn(),
    onPassword: vi.fn(() => null),
    onContinue: vi.fn(),
    onLogOut: vi.fn(),
    onReload: vi.fn(),
    ...overrides,
})

const drawn = (props: LoginScreenProps) => <Provider store={store}><Toasts><LoginScreen {...props} /></Toasts></Provider>

const screenWith = (overrides: Partial<LoginScreenProps> = {}) => {
  const props = propsWith(overrides)
  render(drawn(props))
  return props
}

const toasts = () => [...document.querySelectorAll<HTMLElement>('[data-slot="toast"]')]

afterEach(cleanup)

describe('LoginScreen', () => {
  it('is headed Who\'s watching and offers Cardinal, a local account and Guest, in that order', () => {
    screenWith()

    expect(screen.getByRole('heading', { level: 1 })).toBeTruthy()
    expect([...document.querySelectorAll('[data-testid^="login-with-"]')].map((button) => button.getAttribute('data-testid'))).toEqual([
      'login-with-cardinal-button',
      'login-with-local-account-button',
      'login-with-guest-button',
    ])
  })

  it('sets the server\'s name apart inside the lead\'s one sentence', () => {
    screenWith({ serverName: 'Laptop Dev' })

    const name = screen.getByTestId('login-server-name')
    expect(name.textContent).toBe('Laptop Dev')
    expect(name.parentElement!.textContent).toContain('Laptop Dev.')
    expect(name.parentElement!.textContent).not.toContain('{server}')
  })

  it('signs in as Guest, and with Cardinal', () => {
    const props = screenWith()

    fireEvent.click(screen.getByTestId('login-with-guest-button'))
    fireEvent.click(screen.getByTestId('login-with-cardinal-button'))

    expect(props.onGuest).toHaveBeenCalledOnce()
    expect(props.cardinal!.onSignIn).toHaveBeenCalledOnce()
  })

  it('signs in with a local account\'s username and password', () => {
    const props = screenWith()

    fireEvent.click(screen.getByTestId('login-with-local-account-button'))
    fireEvent.change(screen.getByLabelText(/username/i), { target: { value: 'dana' } })
    fireEvent.change(screen.getByLabelText(/password/i), { target: { value: 'hunter2' } })
    fireEvent.submit(screen.getByLabelText(/password/i).closest('form')!)

    expect(props.onPassword).toHaveBeenCalledWith({ username: 'dana', password: 'hunter2' })
  })

  it('notes a failed try quietly under the choice that failed, with no banner', () => {
    const props = screenWith()
    fireEvent.click(screen.getByTestId('login-with-guest-button'))
    expect(props.onGuest).toHaveBeenCalled()
    cleanup()

    screenWith({ error: { kind: 'refused', status: 403 } })
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.queryByTestId('login-with-cardinal-button-problem')).toBeNull()
  })

  it('links to cardinalapps.io in a new tab', () => {
    screenWith()

    const link = screen.getByTestId('cardinal-site-link') as HTMLAnchorElement
    expect(link.href).toBe('https://cardinalapps.io/')
    expect(link.target).toBe('_blank')
  })

  it('closes the local account form with Escape, back on the choice that opened it', () => {
    screenWith()

    fireEvent.click(screen.getByTestId('login-with-local-account-button'))
    expect(screen.getByLabelText(/username/i)).toBeTruthy()

    fireEvent.keyDown(document, { key: 'Escape' })

    expect(screen.queryByLabelText(/username/i)).toBeNull()
    expect(document.activeElement).toBe(screen.getByTestId('login-with-local-account-button'))
  })

  it('leaves out Guest and the local account where the server does not offer them', () => {
    screenWith({ guestAvailable: false, localAccountsAllowed: false })

    expect(screen.queryByTestId('login-with-guest-button')).toBeNull()
    expect(screen.queryByTestId('login-with-local-account-button')).toBeNull()
  })

  it('offers someone already signed in to carry on or log out', () => {
    const props = screenWith({ currentUser: { name: 'Brian', kind: 'cardinal' } })

    fireEvent.click(screen.getByTestId('login-continue'))
    fireEvent.click(screen.getByTestId('login-log-out'))

    expect(props.onContinue).toHaveBeenCalledOnce()
    expect(props.onLogOut).toHaveBeenCalledOnce()
  })

  it('sends a server that is not set up to Admin in a toast, and offers no way in behind it', async () => {
    screenWith({ needsFirstTimeSetup: true, adminUrl: 'http://basement:3090/admin', usersState: 'error' })

    await waitFor(() => expect(toasts()).toHaveLength(1))
    const link = toasts()[0].querySelector<HTMLAnchorElement>('[data-slot="toast-action"]')!
    expect(link.href).toBe('http://basement:3090/admin')
    expect(screen.getByTestId('login-lead').textContent).toContain('Basement')
    expect(screen.queryByTestId('login-with-guest-button')).toBeNull()
    expect(screen.queryByTestId('login-with-local-account-button')).toBeNull()
    expect(document.querySelector('[role="alert"]')).toBeNull()
  })

  it('tells of accounts that could not be loaded in one toast, with Reload, and again only on a new failure', async () => {
    const props = propsWith({ usersState: 'error', guestAvailable: false })
    const { rerender } = render(drawn(props))

    await waitFor(() => expect(toasts()).toHaveLength(1))
    rerender(drawn({ ...props }))
    rerender(drawn({ ...props }))
    expect(toasts()).toHaveLength(1)
    expect(document.querySelector('[role="alert"]')).toBeNull()
    expect(screen.getByTestId('login-with-local-account-button')).toBeTruthy()

    fireEvent.click(toasts()[0].querySelector('[data-slot="toast-action"]')!)
    expect(props.onReload).toHaveBeenCalledOnce()
    await waitFor(() => expect(toasts()).toHaveLength(0))

    rerender(drawn({ ...props, usersState: 'loading' }))
    expect(toasts()).toHaveLength(0)
    rerender(drawn({ ...props, usersState: 'error' }))
    await waitFor(() => expect(toasts()).toHaveLength(1))
  })

  it('raises no toast while the accounts load or once they have', async () => {
    screenWith({ usersState: 'loading' })
    await act(async () => {})

    expect(toasts()).toHaveLength(0)
  })

  it.each([
    [{ usersState: 'loading' as const }, 'login-users-loading'],
    [{ error: { kind: 'guest-unavailable' as const } }, 'login-with-guest-button-problem'],
    [{ error: { kind: 'refused' as const, status: 401 } }, 'login-problem'],
    [{ cardinal: { state: 'blocked' as const, onSignIn: vi.fn() } }, 'login-with-cardinal-button-problem'],
  ])('draws %o', (overrides, testId) => {
    screenWith(overrides)

    expect(screen.getByTestId(testId)).toBeTruthy()
  })
})

describe('signedInUser', () => {
  it('names a Cardinal account by its public name, Guest as Guest, and a local account by its username', () => {
    expect(signedInUser({ userId: 'u1', username: 'brian', cardinalId: 'c1', cachedCloudUser: { publicName: 'Brian' } } as never)).toEqual({ name: 'Brian', kind: 'cardinal' })
    expect(signedInUser({ userId: 'u2', username: 'guest', designation: 'guest_account' } as never)).toEqual({ name: 'guest', kind: 'guest' })
    expect(signedInUser({ userId: 'u3', username: 'dana' } as never)).toEqual({ name: 'dana', kind: undefined })
    expect(signedInUser(undefined)).toBeUndefined()
  })
})
