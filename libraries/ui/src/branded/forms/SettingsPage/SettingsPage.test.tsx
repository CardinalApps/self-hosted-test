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
import { CardinalApp } from '../../../lib/env/cardinal'
import { ShortcutsTab } from '../SettingsTabs'
import { SettingsPage } from './SettingsPage'
import type { SettingsTab } from './SettingsPage'
import { useOpenSettings, useSettingsShortcut } from './useOpenSettings'

const { api } = vi.hoisted(() => ({ api: vi.fn(() => Promise.resolve({})) }))

vi.mock('../../../lib/mediaServer/mediaServerAPI', async (importOriginal) => ({
  ...await importOriginal<typeof import('../../../lib/mediaServer/mediaServerAPI')>(),
  default: api,
}))

const { Cinema, WithSections, AtSettings, UnknownTab, OpenedFromAPage } = composeStories(stories)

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
    expect(navigate).toHaveBeenCalledWith('/settings', expect.objectContaining({ state: expect.anything() }))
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

const tabs: SettingsTab[] = [
  { id: 'general', name: 'General', content: <input aria-label="A field" data-testid="a-field" /> },
  { id: 'keyboard-shortcuts', name: 'Keyboard Shortcuts', content: <ShortcutsTab app={CardinalApp.CINEMA} /> },
  { id: 'theme', name: 'Theme', content: <><button type="button" aria-haspopup="menu" aria-expanded="true">Pick</button><button type="button" aria-expanded="true">Edit</button></> },
]

const Shortcut = () => {
  useSettingsShortcut()

  return null
}

const Elsewhere = () => {
  const { navigate } = useContext(RouterContext)
  const open = useOpenSettings()

  return (
    <>
      <button type="button" onClick={open}>Open</button>
      <button type="button" onClick={() => navigate(1)}>Forward</button>
      <button type="button" onClick={() => navigate(-1)}>Back</button>
    </>
  )
}

// An app's routes: settings, and every other page with a way into it and the browser's Back and Forward.
const App = ({ entries }: { entries: string[] }) => (
  <Provider store={store}>
    <MemoryRouter initialEntries={entries} initialIndex={entries.length - 1}>
      <Routed>
        <Shortcut />
        <Routes>
          <Route path="/settings/*" element={<SettingsPage title="Settings" tabs={tabs} notFound={<p>Not found</p>} />} />
          <Route path="*" element={<Elsewhere />} />
        </Routes>
      </Routed>
    </MemoryRouter>
  </Provider>
)

const where = () => screen.getByTestId('where').textContent
const close = () => screen.getByTestId('settings-close')

describe('leaving the settings page', () => {
  afterEach(cleanup)

  it('has a named button for it', () => {
    inStore(<Cinema />)

    expect(close().tagName).toBe('BUTTON')
    expect(close().getAttribute('type')).toBe('button')
    expect(screen.getByRole('button', { name: 'Close settings' })).toBe(close())
  })

  it('goes back to the page settings was opened from, as one Back does', () => {
    render(<App entries={['/', '/movies']} />)
    fireEvent.click(screen.getByRole('button', { name: 'Open' }))
    expect(where()).toBe('/settings/general')

    fireEvent.click(close())

    expect(where()).toBe('/movies')
    fireEvent.click(screen.getByRole('button', { name: 'Forward' }))
    expect(where()).toBe('/settings/general')
  })

  it('goes back in one step after several tab switches', () => {
    render(<App entries={['/', '/movies']} />)
    fireEvent.click(screen.getByRole('button', { name: 'Open' }))
    fireEvent.click(screen.getByTestId('settings-tab-keyboard-shortcuts'))
    fireEvent.click(screen.getByTestId('settings-tab-theme'))
    fireEvent.click(screen.getByTestId('settings-tab-general'))
    fireEvent.click(screen.getByTestId('settings-tab-keyboard-shortcuts'))
    expect(where()).toBe('/settings/keyboard-shortcuts')

    fireEvent.click(close())

    expect(where()).toBe('/movies')
    fireEvent.click(screen.getByRole('button', { name: 'Back' }))
    expect(where()).toBe('/')
  })

  it("goes to the app's home when settings was the address it was opened at, in place of it", () => {
    render(<App entries={['/movies', '/settings/keyboard-shortcuts']} />)
    fireEvent.click(screen.getByTestId('settings-tab-general'))

    fireEvent.click(close())

    expect(where()).toBe('/')
    fireEvent.click(screen.getByRole('button', { name: 'Back' }))
    expect(where()).toBe('/movies')
  })

  it('leaves with Esc from the page', () => {
    render(<App entries={['/movies']} />)
    fireEvent.click(screen.getByRole('button', { name: 'Open' }))

    fireEvent.keyDown(screen.getByTestId('settings-tab-general'), { key: 'Escape' })

    expect(where()).toBe('/movies')
  })

  it('leaves with Esc when nothing has focus', () => {
    render(<App entries={['/movies']} />)
    fireEvent.click(screen.getByRole('button', { name: 'Open' }))

    fireEvent.keyDown(document.body, { key: 'Escape' })

    expect(where()).toBe('/movies')
  })

  it('stays on Esc that a field, an open popup or a modifier has', () => {
    render(<App entries={['/movies']} />)
    fireEvent.click(screen.getByRole('button', { name: 'Open' }))

    fireEvent.keyDown(screen.getByTestId('a-field'), { key: 'Escape' })
    expect(where()).toBe('/settings/general')

    fireEvent.keyDown(document.body, { key: 'Escape', shiftKey: true })
    expect(where()).toBe('/settings/general')

    const handled = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
    handled.preventDefault()
    act(() => { screen.getByTestId('a-field').dispatchEvent(handled) })
    expect(where()).toBe('/settings/general')

    fireEvent.click(screen.getByTestId('settings-tab-theme'))
    fireEvent.keyDown(document.body, { key: 'Escape' })
    expect(where()).toBe('/settings/theme')
  })

  it('stays on Esc while a shortcut is being recorded, which Esc calls off', () => {
    render(<App entries={['/movies']} />)
    fireEvent.click(screen.getByRole('button', { name: 'Open' }))
    fireEvent.click(screen.getByTestId('settings-tab-keyboard-shortcuts'))
    const keys = screen.getByTestId('shortcut-keys-0')
    fireEvent.click(keys)
    expect(keys.getAttribute('aria-pressed')).toBe('true')

    fireEvent.keyDown(keys, { key: 'Escape' })

    expect(where()).toBe('/settings/keyboard-shortcuts')
    expect(screen.getByTestId('shortcut-keys-0').getAttribute('aria-pressed')).toBe('false')

    fireEvent.keyDown(screen.getByTestId('shortcut-keys-0'), { key: 'Escape' })
    expect(where()).toBe('/movies')
  })

  it('stays on Esc from outside the page, as a popup drawn over it is', () => {
    render(<App entries={['/movies']} />)
    fireEvent.click(screen.getByRole('button', { name: 'Open' }))
    const popup = document.createElement('div')
    popup.tabIndex = -1
    document.body.append(popup)

    fireEvent.keyDown(popup, { key: 'Escape' })

    expect(where()).toBe('/settings/general')
    popup.remove()
  })

  it('stays where it is when the open-settings shortcut is pressed again', () => {
    render(<App entries={['/movies']} />)
    fireEvent.click(screen.getByRole('button', { name: 'Open' }))
    fireEvent.click(screen.getByTestId('settings-tab-keyboard-shortcuts'))

    act(() => { store.dispatch({ type: shortcutActions.OPEN_SETTINGS }) })

    expect(where()).toBe('/settings/keyboard-shortcuts')
    expect(layoutSelectors.settingsPanelOpen(store.getState())).toBe(false)
  })

  it('shows the way back in its story', () => {
    inStore(<OpenedFromAPage />)
    fireEvent.click(close())

    expect(screen.getByTestId('elsewhere')).toBeTruthy()
  })
})
