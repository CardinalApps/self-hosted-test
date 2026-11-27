import { StrictMode } from 'react'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, renderHook } from '@testing-library/react'
import { Provider } from 'react-redux'
import { TELEMETRY_SLUG } from '@cardinalapps/app-settings/src/common/telemetry'

import { store } from '../store'
import { globalActions } from '../store/constants/actions'
import { settingsActions } from '../store/slices/settings'
import { CardinalApp } from '../lib/env/cardinal'

import useTelemetry from './useTelemetry'

const { capturePageView } = vi.hoisted(() => ({ capturePageView: vi.fn() }))

vi.mock('../lib/telemetry', async (importOriginal) => ({
  ...await importOriginal<typeof import('../lib/telemetry')>(),
  capturePageView,
}))

const wrapper = ({ children }: { children: ReactNode }) => (
  <StrictMode>
    <Provider store={store}>{children}</Provider>
  </StrictMode>
)

const setTelemetry = (on: boolean) => act(() => {
  store.dispatch(settingsActions.set({ key: TELEMETRY_SLUG, value: on }))
})

beforeEach(() => {
  store.dispatch({ type: globalActions.RESET })
  capturePageView.mockReset()
})

afterEach(() => {
  cleanup()
})

describe('useTelemetry', () => {
  it('captures each page view once', () => {
    setTelemetry(true)

    const { rerender } = renderHook(({ path }) => useTelemetry(CardinalApp.MUSIC, path), {
      wrapper,
      initialProps: { path: '/albums' },
    })
    rerender({ path: '/artists' })

    expect(capturePageView.mock.calls).toEqual([
      [CardinalApp.MUSIC, '/albums'],
      [CardinalApp.MUSIC, '/artists'],
    ])
  })

  it('captures the page it is on again when telemetry is switched back on', () => {
    setTelemetry(true)
    renderHook(() => useTelemetry(CardinalApp.MUSIC, '/albums'), { wrapper })

    setTelemetry(false)
    setTelemetry(true)

    expect(capturePageView).toHaveBeenCalledTimes(2)
  })
})
