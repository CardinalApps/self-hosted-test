import { useMemo } from 'react'
import type { Meta, StoryObj } from '@storybook/react'
import { Link, MemoryRouter, Navigate, Route, Router, Routes, useLocation, useNavigate, useParams } from 'react-router-dom'

import { RouterContext } from '../../../context/router'
import type { RouterContextType } from '../../../context/router'
import { CardinalApp } from '../../../lib/env/cardinal'
import { SettingRow, SettingsSection } from '../SettingRow'
import { GeneralTab, ShortcutsTab } from '../SettingsTabs'
import { SettingsPage } from './SettingsPage'
import type { SettingsTab } from './SettingsPage'
import { OPENED_IN_APP } from './useOpenSettings'

// The router an app's root gives ui, around the route an app mounts the page on.
const Routed = ({ tabs }: { tabs: SettingsTab[] }) => {
  const navigate = useNavigate()
  const location = useLocation()
  const router = useMemo<RouterContextType>(() => ({
    Router, Routes, Route, Navigate, Link, useParams, useLocation, navigate, location,
  }), [navigate, location])

  return (
    <RouterContext.Provider value={router}>
      <Routes>
        <Route
          path="/settings/*"
          element={<SettingsPage title="Settings" tabs={tabs} notFound={<p data-testid="page-not-found">Not found</p>} className="pt-m" />}
        />
        <Route path="*" element={<p data-testid="elsewhere">Elsewhere</p>} />
      </Routes>
    </RouterContext.Provider>
  )
}

// `from`: the page settings was opened from, as the user menu and the shortcut open it.
const Frame = ({ at, from, tabs }: { at: string, from?: string, tabs: SettingsTab[] }) => (
  <MemoryRouter initialEntries={from ? [from, { pathname: at, state: OPENED_IN_APP }] : [at]} initialIndex={from ? 1 : 0}>
    <Routed tabs={tabs} />
  </MemoryRouter>
)

const general: SettingsTab = {
  id: 'general',
  section: 'Global',
  name: 'General',
  content: <GeneralTab app={CardinalApp.CINEMA} settings={['open_apps_in_new_tab', 'developer_mode']} />,
}
const shortcuts: SettingsTab = { id: 'keyboard-shortcuts', name: 'Keyboard Shortcuts', content: <ShortcutsTab app={CardinalApp.CINEMA} /> }
const playback: SettingsTab = {
  id: 'music-playback',
  section: 'Music',
  name: 'Music Playback',
  content: <SettingsSection label="Music Player"><SettingRow label="Playback timeout" help="How long a track may take to start before it's skipped.">{() => <span className="type-body text-text">5000 ms</span>}</SettingRow></SettingsSection>,
}

const meta = {
  title: 'Branded/Forms/SettingsPage',
  component: Frame,
  parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof Frame>

export default meta

type Story = StoryObj<typeof meta>

/** Cinema's: General and Keyboard Shortcuts, at General. */
export const Cinema: Story = { args: { at: '/settings/general', tabs: [general, shortcuts] } }

/** A second section of tabs, as Music's Music Playback starts. */
export const WithSections: Story = { args: { at: '/settings/music-playback', tabs: [general, shortcuts, playback] } }

/** `/settings` alone goes to the first tab. */
export const AtSettings: Story = { args: { at: '/settings', tabs: [general, shortcuts] } }

/** An address under /settings that names no tab is the app's not-found page. */
export const UnknownTab: Story = { args: { at: '/settings/theme', tabs: [general, shortcuts] } }

/** Opened from a page of the app: Close (and Esc) go back to it. */
export const OpenedFromAPage: Story = { args: { at: '/settings/keyboard-shortcuts', from: '/movies', tabs: [general, shortcuts] } }
