import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ReactNode } from 'react'
import { act, cleanup, renderHook } from '@testing-library/react'
import { Provider } from 'react-redux'

import useLoginForm, { validateLoginCredentials } from './useLoginForm'
import { store } from '../../../store'
import { globalActions } from '../../../store/constants/actions'
import { toastActions } from '../../../store/slices/toast'
import { RouterContext } from '../../../context/router'
import type { RouterContextType } from '../../../context/router'

const { api } = vi.hoisted(() => ({ api: vi.fn() }))

vi.mock('../../../lib/mediaServer/mediaServerAPI', async (importOriginal) => ({
  ...await importOriginal<typeof import('../../../lib/mediaServer/mediaServerAPI')>(),
  default: api,
}))

const navigate = vi.fn()

const wrapper = ({ children }: { children: ReactNode }) => (
  <Provider store={store}>
    <RouterContext.Provider value={{ navigate } as unknown as RouterContextType}>{children}</RouterContext.Provider>
  </Provider>
)

// Users load with whatever the test gives; a sign-in answers with `login`.
const serve = ({ users = [] as unknown[], login = (): Promise<unknown> => new Promise(() => undefined) } = {}) => {
  api.mockImplementation((endpoint: string) => endpoint === '/users/public' ? Promise.resolve(users) : login())
}

const settle = () => act(async () => {
  await new Promise((resolve) => setTimeout(resolve, 0))
})

beforeEach(() => {
  localStorage.clear()
  store.dispatch({ type: globalActions.RESET })
  api.mockReset()
  navigate.mockReset()
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
})

afterEach(() => {
  cleanup()
  store.dispatch(toastActions.flushQueue())
})

describe('validateLoginCredentials', () => {
  it('needs a username and nothing else', () => {
    expect(validateLoginCredentials({ username: '', password: 'pw' })).toEqual({ username: 'required' })
    expect(validateLoginCredentials({})).toEqual({ username: 'required' })
    expect(validateLoginCredentials({ username: 'kid', password: '' })).toEqual({})
  })
})

describe('useLoginForm', () => {
  it('offers Guest once the server lists it, and names the owner', async () => {
    serve({ users: [
      { userId: 'local-1', isOwner: true, cachedCloudUser: { publicName: 'Brian' } },
      { userId: 'local-guest', designation: 'guest_account' },
    ] })

    const { result } = renderHook(() => useLoginForm(), { wrapper })
    expect(result.current.usersState).toBe('loading')
    expect(result.current.guestAvailable).toBe(false)
    await settle()

    expect(result.current.usersState).toBe('loaded')
    expect(result.current.guestAvailable).toBe(true)
    expect(result.current.ownerAccount).toEqual({ publicName: 'Brian' })
  })

  it('reports a user list it could not load', async () => {
    api.mockImplementation(() => Promise.reject(new Error('down')))

    const { result } = renderHook(() => useLoginForm(), { wrapper })
    await settle()

    expect(result.current.usersState).toBe('error')
  })

  it('does not send a sign-in without a username', async () => {
    serve()
    const { result } = renderHook(() => useLoginForm(), { wrapper })
    await settle()

    let errors: ReturnType<typeof result.current.signInWithPassword>
    act(() => { errors = result.current.signInWithPassword({ username: '', password: 'pw' }) })

    expect(errors).toEqual({ username: 'required' })
    expect(api.mock.calls.filter(([endpoint]) => endpoint === '/auth/login')).toHaveLength(0)
  })

  it('signs in with a username and password', async () => {
    serve()
    const { result } = renderHook(() => useLoginForm(), { wrapper })
    await settle()

    let errors: ReturnType<typeof result.current.signInWithPassword>
    act(() => { errors = result.current.signInWithPassword({ username: 'kid', password: 'pw' }) })

    expect(errors).toBeNull()
    const [, , options] = api.mock.calls.find(([endpoint]) => endpoint === '/auth/login')!
    expect(options.body).toMatchObject({ username: 'kid', password: 'pw' })
    expect(result.current.pending).toBe(true)
  })

  it('keeps the refusal of a sign-in for the view to show', async () => {
    serve({ login: () => Promise.reject({ status: 403, message: 'Login was not successful.' }) })
    const { result } = renderHook(() => useLoginForm(), { wrapper })
    await settle()

    act(() => { result.current.signInWithPassword({ username: 'kid', password: 'wrong' }) })
    await settle()

    expect(result.current.error).toMatchObject({ kind: 'refused', status: 403, message: 'Login was not successful.' })
    expect(result.current.pending).toBe(false)
  })

  it('says Guest is unavailable when the server lists none', async () => {
    serve()
    const { result } = renderHook(() => useLoginForm(), { wrapper })
    await settle()

    act(() => result.current.signInAsGuest())

    expect(result.current.error).toEqual({ kind: 'guest-unavailable' })
  })

  it('signs Guest in by its local user id', async () => {
    serve({ users: [{ userId: 'local-guest', designation: 'guest_account' }] })
    const { result } = renderHook(() => useLoginForm(), { wrapper })
    await settle()

    act(() => result.current.signInAsGuest())

    const [, , options] = api.mock.calls.find(([endpoint]) => endpoint === '/auth/login')!
    expect(options.body).toMatchObject({ userId: 'local-guest' })
  })
})
