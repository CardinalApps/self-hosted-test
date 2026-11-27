import { StrictMode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render } from '@testing-library/react'
import { Provider } from 'react-redux'

import AppLogin from './AppLogin'
import { routes } from './routes'
import { store } from '../../../store'
import { globalActions } from '../../../store/constants/actions'
import { toastSelectors } from '../../../store/slices/toast'
import mediaServerLogin from '../../../store/slices/mediaServerUser/thunks/login'
import { RouterContext } from '../../../context/router'
import type { RouterContextType } from '../../../context/router'

const { api, loginScreen } = vi.hoisted(() => ({ api: vi.fn(), loginScreen: vi.fn() }))

vi.mock('../../../lib/mediaServer/mediaServerAPI', async (importOriginal) => ({
  ...await importOriginal<typeof import('../../../lib/mediaServer/mediaServerAPI')>(),
  default: api,
}))

vi.mock('../LoginScreen', () => ({
  default: (props: unknown) => {
    loginScreen(props)
    return null
  },
}))

const renderAppLogin = () => {
  const navigate = vi.fn()

  render(
    <StrictMode>
      <Provider store={store}>
        <RouterContext.Provider value={{ navigate } as unknown as RouterContextType}>
          <AppLogin loginWithCardinalButton={null} />
        </RouterContext.Provider>
      </Provider>
    </StrictMode>,
  )

  return { navigate }
}

// Lets the requests the mount started settle, along with whatever they dispatch
const settle = () => act(async () => {
  await new Promise((resolve) => setTimeout(resolve, 0))
})

beforeEach(() => {
  localStorage.clear()
  store.dispatch({ type: globalActions.RESET })
  api.mockReset()
  loginScreen.mockReset()
  api.mockImplementation(() => new Promise(() => undefined))
})

afterEach(() => {
  cleanup()
})

describe('AppLogin', () => {
  // A click before the users arrive finds no guest account to log into
  it('offers the guest account only once the users say there is one', async () => {
    let answer: (users: unknown) => void = () => undefined
    api.mockImplementation(() => new Promise((resolve) => { answer = resolve }))
    const offered = () => loginScreen.mock.lastCall?.[0]?.allowGuestAccount

    renderAppLogin()
    await settle()
    expect(offered()).toBe(false)

    await act(async () => answer([{ userId: 'g1', designation: 'guest_account' }]))
    expect(offered()).toBe(true)
  })

  it('announces a user list it could not load once', async () => {
    api.mockImplementation(() => Promise.reject(new Error('down')))
    vi.spyOn(console, 'error').mockImplementation(() => undefined)

    renderAppLogin()
    await settle()

    expect(toastSelectors.numInQueue(store.getState())).toBe(1)
  })

  // The login screen is no place to come back to once the login has gone through
  it('leaves the login screen in place of it after a login', async () => {
    store.dispatch(mediaServerLogin.fulfilled(
      { user: { userId: 'u1' }, redirectOutOfNextLoginPageVisit: true } as never,
      'request',
      {} as never,
    ))

    const { navigate } = renderAppLogin()
    await settle()

    expect(navigate).toHaveBeenCalled()
    for (const call of navigate.mock.calls) {
      expect(call).toEqual([routes.ROOT, { replace: true }])
    }
  })
})
