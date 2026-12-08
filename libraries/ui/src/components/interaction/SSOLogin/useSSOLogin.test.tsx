import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ReactNode } from 'react'
import { act, cleanup, renderHook } from '@testing-library/react'
import { Provider } from 'react-redux'

import useSSOLogin from './useSSOLogin'
import authAPI from '../../../lib/auth/authAPI'
import { store } from '../../../store'
import { toastActions } from '../../../store/slices/toast'

vi.mock('../../../lib/auth/authAPI', () => ({
  default: vi.fn(() => Promise.resolve({ interactiveLoginUrl: 'https://account.test/sso/abc' })),
}))

let popup: { closed: boolean, location: { href: string }, focus: () => void, close: () => void }

const wrapper = ({ children }: { children: ReactNode }) => <Provider store={store}>{children}</Provider>

beforeEach(() => {
  vi.useFakeTimers()
  vi.mocked(authAPI).mockClear()
  popup = { closed: false, location: { href: '' }, focus: vi.fn(), close: vi.fn() }
  vi.stubGlobal('open', vi.fn(() => popup))
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  store.dispatch(toastActions.flushQueue())
})

describe('useSSOLogin', () => {
  it('opens the popup on the interactive session', async () => {
    const { result } = renderHook(() => useSSOLogin({ appId: 'app-id' }), { wrapper })

    await act(async () => result.current.open())

    expect(popup.location.href).toBe('https://account.test/sso/abc')
    expect(result.current.isOpen).toBe(true)
    expect(result.current.outcome).toBeUndefined()
  })

  // A blocked popup is something a view can say; the session it would have used is never asked for
  it('reports a blocked popup without starting a session', async () => {
    vi.stubGlobal('open', vi.fn(() => null))
    const { result } = renderHook(() => useSSOLogin({ appId: 'app-id' }), { wrapper })

    await act(async () => result.current.open())

    expect(result.current.outcome).toBe('blocked')
    expect(authAPI).not.toHaveBeenCalled()
  })

  it('reports a popup closed before the sign-in finished', async () => {
    const { result } = renderHook(() => useSSOLogin({ appId: 'app-id' }), { wrapper })

    await act(async () => result.current.open())
    popup.closed = true
    act(() => { vi.advanceTimersByTime(500) })

    expect(result.current.outcome).toBe('closed')
    expect(result.current.isOpen).toBe(false)
  })

  it('reports the auth server refusing to start a session', async () => {
    vi.mocked(authAPI).mockImplementationOnce(() => Promise.reject(new Error('no')))
    const { result } = renderHook(() => useSSOLogin({ appId: 'app-id' }), { wrapper })

    await act(async () => result.current.open())

    expect(result.current.outcome).toBe('failed')
    expect(popup.close).toHaveBeenCalled()
  })
})
