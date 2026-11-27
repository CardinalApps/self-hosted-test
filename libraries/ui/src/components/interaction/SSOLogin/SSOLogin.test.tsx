import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { StrictMode } from 'react'
import { act, cleanup, fireEvent, render } from '@testing-library/react'
import { Provider } from 'react-redux'

import SSOLogin from './SSOLogin'
import { store } from '../../../store'

vi.mock('../../../lib/auth/authAPI', () => ({
  default: vi.fn(() => Promise.resolve({ interactiveLoginUrl: 'https://account.test/sso/abc' })),
}))

let popup: { closed: boolean, location: { href: string }, focus: () => void, close: () => void }

beforeEach(() => {
  vi.useFakeTimers()
  popup = { closed: false, location: { href: '' }, focus: vi.fn(), close: vi.fn() }
  vi.stubGlobal('open', vi.fn(() => popup))
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const openPopup = async (onPopupClosed: () => void) => {
  const view = render(
    <StrictMode>
      <Provider store={store}>
        <SSOLogin appId="app-id" onPopupClosed={onPopupClosed} />
      </Provider>
    </StrictMode>,
  )

  await act(async () => {
    fireEvent.click(view.container.querySelector('.login-with-cardinal-button')!)
  })

  return view
}

describe('SSOLogin', () => {
  it('reports the popup closing while it is mounted', async () => {
    const onPopupClosed = vi.fn()
    await openPopup(onPopupClosed)

    popup.closed = true
    act(() => { vi.advanceTimersByTime(500) })

    expect(onPopupClosed).toHaveBeenCalledTimes(1)
  })

  it('stops watching the popup once it unmounts', async () => {
    const onPopupClosed = vi.fn()
    const view = await openPopup(onPopupClosed)

    view.unmount()
    popup.closed = true
    vi.advanceTimersByTime(500)

    expect(onPopupClosed).not.toHaveBeenCalled()
  })
})
