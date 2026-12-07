import { useContext, useMemo } from 'react'
import type { ReactNode } from 'react'
import { composeStories } from '@storybook/react'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { Provider } from 'react-redux'
import { Link, MemoryRouter, Navigate, Route, Router, Routes, useLocation, useNavigate, useParams } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { RouterContext } from '../../../context/router'
import type { RouterContextType } from '../../../context/router'
import { store } from '../../../store'
import { shortcutActions } from '../../../store/constants/actions'
import { appActions } from '../../../store/slices/app'
import { layoutSelectors } from '../../../store/slices/layout'
import * as stories from './SettingsPage.stories'
import { useOpenSettings, useSettingsShortcut } from './useOpenSettings'

const { api } = vi.hoisted(() => ({ api: vi.fn(() => Promise.resolve({})) }))

vi.mock('../../../lib/mediaServer/mediaServerAPI', async (importOriginal) => ({
  ...await importOriginal<typeof import('../../../lib/mediaServer/mediaServerAPI')>(),
  default: api,
}))

const { Cinema, WithSections, AtSettings, UnknownTab } = composeStories(stories)

const inStore = (node: ReactNode) => render(<Provider store={store}>{node}</Provider>)

describe('the settings page', () => {
  afterEach(cleanup)

  it('shows the tab its address names, marked in the list, and only that tab', () => {
    inStore(<Cinema />)

    expect(screen.getByTestId('settings-tab-general').getAttribute('aria-current')).toBe('page')
    expect(screen.getByTestId('settings-tab-keyboard-shortcuts').getAttribute('aria-current')).toBeNull()
    expect(screen.getByTestId('settings-tab-panel-general')).toBeTruthy()
    expect(screen.queryByTestId('settings-tab-panel-keyboard-shortcuts')).toBeNull()
    expect(screen.getByRole('heading', { level: 1, name: 'Settings' })).toBeTruthy()
    expect(screen.getByRole('heading', { level: 2, name: 'General' })).toBeTruthy()
  })

  it("links each tab to its own address and follows one when it's chosen", () => {
    inStore(<Cinema />)

    const shortcuts = screen.getByTestId('settings-tab-keyboard-shortcuts')
    expect(shortcuts.getAttribute('href')).toBe('/settings/keyboard-shortcuts')
    fireEvent.click(shortcuts)

    expect(screen.getByTestId('settings-tab-panel-keyboard-shortcuts')).toBeTruthy()
    expect(screen.getByTestId('settings-tab-keyboard-shortcuts').getAttribute('aria-current')).toBe('page')
  })

  it('groups the tabs under their sections', () => {
    inStore(<WithSections />)

    expect(screen.getByRole('list', { name: 'Global' }).querySelectorAll('li')).toHaveLength(2)
    expect(screen.getByRole('list', { name: 'Music' }).querySelectorAll('li')).toHaveLength(1)
    expect(screen.getByTestId('settings-tab-panel-music-playback')).toBeTruthy()
  })

  it('goes from /settings to the first tab', () => {
    inStore(<AtSettings />)

    expect(screen.getByTestId('settings-tab-panel-general')).toBeTruthy()
  })

  it("is the app's not-found page at a tab it doesn't have", () => {
    inStore(<UnknownTab />)

    expect(screen.getByTestId('page-not-found')).toBeTruthy()
    expect(screen.queryByTestId('settings-page')).toBeNull()
  })

  it("fetches the account's settings when it opens", () => {
    store.dispatch(appActions.setCardinalApp('cinema'))
    api.mockClear()
    inStore(<Cinema />)

    expect(api).toHaveBeenCalledWith('/settings/cinema', 'GET', expect.anything())
  })
})

// A router like an app root's, that reports where it is.
const Harness = ({ at, children }: { at: string, children: ReactNode }) => (
  <Provider store={store}>
    <MemoryRouter initialEntries={[at]}>
      <Routed>{children}</Routed>
    </MemoryRouter>
  </Provider>
)

const Routed = ({ children }: { children: ReactNode }) => {
  const navigate = useNavigate()
  const location = useLocation()
  const router = useMemo<RouterContextType>(() => ({ Router, Routes, Route, Navigate, Link, useParams, useLocation, navigate, location }), [navigate, location])

  return <RouterContext.Provider value={router}>{children}<Where /></RouterContext.Provider>
}

const Where = () => <p data-testid="where">{useContext(RouterContext).location.pathname}</p>

const Opener = () => {
  const open = useOpenSettings()
  useSettingsShortcut()

  return <button type="button" onClick={open}>Open</button>
}

describe('the ways to the settings page', () => {
  afterEach(cleanup)

  it('goes to /settings from elsewhere, and nowhere from settings', () => {
    const navigate = vi.fn()
    const Spy = () => {
      const router = useContext(RouterContext)

      return <RouterContext.Provider value={{ ...router, navigate }}><Opener /></RouterContext.Provider>
    }

    render(<Harness at="/movies"><Spy /></Harness>)
    fireEvent.click(screen.getByRole('button'))
    expect(navigate).toHaveBeenCalledWith('/settings')
    cleanup()

    navigate.mockClear()
    render(<Harness at="/settings/keyboard-shortcuts"><Spy /></Harness>)
    fireEvent.click(screen.getByRole('button'))
    expect(navigate).not.toHaveBeenCalled()
  })

  it('takes the open-settings shortcut as a visit to the page, and clears it for the next press', () => {
    render(<Harness at="/tv"><Opener /></Harness>)
    expect(screen.getByTestId('where').textContent).toBe('/tv')

    act(() => { store.dispatch({ type: shortcutActions.OPEN_SETTINGS }) })

    expect(screen.getByTestId('where').textContent).toBe('/settings')
    expect(layoutSelectors.settingsPanelOpen(store.getState())).toBe(false)
  })
})
