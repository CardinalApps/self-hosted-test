import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { Provider } from 'react-redux'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { store } from '../../../store'
import { Toasts } from '../../feedback/Toasts'
import type { LoginFormModel } from '../../../components/features/AppBase/useLoginForm'
import type { SSOLoginModel } from '../../../components/interaction/SSOLogin/useSSOLogin'
import { BrandedLogin } from './BrandedLogin'

// The headless login form and the SSO popup are stood in for, as in the cloud gate's test.
const form = { current: {} as LoginFormModel }
const sso = { current: {} as SSOLoginModel }
const cardinal = { popup: { instanceId: 'inst-1', serverName: 'Basement' }, onSSOSuccess: vi.fn() }
const ssoOptions = vi.fn()

vi.mock('../../../components/features/AppBase/useLoginForm', () => ({
  default: () => form.current,
  useCardinalSignIn: () => cardinal,
}))
vi.mock('../../../components/interaction/SSOLogin/useSSOLogin', () => ({
  default: (options: unknown) => {
    ssoOptions(options)
    return sso.current
  },
}))

beforeEach(() => {
  form.current = {
    usersState: 'loaded',
    guestAvailable: true,
    localAccountsAllowed: true,
    signedIn: true,
    currentUser: { userId: 'u1', username: 'brian', cardinalId: 'c1', cachedCloudUser: { publicName: 'Brian' } },
    pending: false,
    needsFirstTimeSetup: false,
    ownerAccount: { publicName: 'Dana' },
    signInAsGuest: vi.fn(),
    signInWithPassword: vi.fn(() => null),
    continueAsCurrentUser: vi.fn(),
    logOut: vi.fn(),
  } as unknown as LoginFormModel
  sso.current = { open: vi.fn(), isOpen: false, outcome: 'blocked' }
})

afterEach(cleanup)

const drawn = () => render(<Provider store={store}><Toasts><BrandedLogin appName="Cardinal Cinema" cardinalAppId="app-id" /></Toasts></Provider>)

describe('BrandedLogin', () => {
  it('draws the login form\'s state and sends each choice back to it', () => {
    drawn()

    expect(screen.getByTestId('login-current-session').textContent).toContain('Brian')
    expect(screen.getByTestId('login-screen').textContent).not.toContain('Dana')
    expect(screen.getByTestId('login-with-cardinal-button-problem')).toBeTruthy()

    fireEvent.click(screen.getByTestId('login-continue'))
    fireEvent.click(screen.getByTestId('login-log-out'))
    fireEvent.click(screen.getByTestId('login-with-cardinal-button'))

    expect(form.current.continueAsCurrentUser).toHaveBeenCalledOnce()
    expect(form.current.logOut).toHaveBeenCalledOnce()
    expect(sso.current.open).toHaveBeenCalledOnce()
    expect(ssoOptions).toHaveBeenCalledWith(expect.objectContaining({ appId: 'app-id', instanceId: 'inst-1', onSSOSuccess: cardinal.onSSOSuccess }))
  })

  it('points a server that still needs setting up to its own Admin app', async () => {
    form.current = { ...form.current, signedIn: false, needsFirstTimeSetup: true }
    drawn()

    await waitFor(() => expect(document.querySelector('[data-slot="toast-action"]')).toBeTruthy())
    expect(document.querySelector<HTMLAnchorElement>('[data-slot="toast-action"]')!.href).toBe(`${window.location.origin}/admin`)
  })
})
