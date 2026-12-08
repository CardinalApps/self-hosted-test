import { cleanup, render } from '@testing-library/react'
import { Provider } from 'react-redux'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { store } from '../../../../store'
import { Toasts } from '../../../feedback/Toasts'
import { NotificationsButton } from './Notifications'

afterEach(cleanup)

describe('NotificationsButton', () => {
  it('shows nothing and asks for nothing without Notifications.Read', () => {
    const fetch = vi.spyOn(globalThis, 'fetch')
    const { container } = render(<Provider store={store}><Toasts><NotificationsButton /></Toasts></Provider>)

    expect(container.querySelector('[data-testid="header-notifications"]')).toBeNull()
    expect(fetch.mock.calls.some(([url]) => String(url).includes('/notifications'))).toBe(false)
    fetch.mockRestore()
  })
})
