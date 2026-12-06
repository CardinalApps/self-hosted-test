import { composeStories } from '@storybook/react'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { Provider } from 'react-redux'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { store } from '../../../store'
import * as stories from './SettingsTabs.stories'

const { api } = vi.hoisted(() => ({ api: vi.fn() }))

vi.mock('../../../lib/mediaServer/mediaServerAPI', async (importOriginal) => ({
  ...await importOriginal<typeof import('../../../lib/mediaServer/mediaServerAPI')>(),
  default: api,
}))

const { General, GeneralForCinema, Shortcuts } = composeStories(stories)

const inStore = (node: React.ReactNode) => render(<Provider store={store}>{node}</Provider>)

describe('the shared General tab', () => {
  afterEach(cleanup)

  it('shows only the settings the app names, in sections that have any', () => {
    inStore(<GeneralForCinema />)

    expect(screen.getByTestId('setting-open_apps_in_new_tab')).toBeTruthy()
    expect(screen.getByTestId('setting-developer_mode')).toBeTruthy()
    expect(screen.queryByTestId('setting-enable_glass')).toBeNull()
    expect(screen.queryByTestId('setting-enable_custom_context_menu')).toBeNull()
    expect(screen.queryByText('Appearance')).toBeNull()
  })

  it('keeps its own order and sections whatever order the app names them in', () => {
    inStore(<General settings={['developer_mode', 'enable_glass', 'open_apps_in_new_tab', 'floating_playback_sidebar', 'enable_custom_context_menu']} />)

    expect(screen.getAllByRole('switch').map((each) => each.getAttribute('data-testid'))).toEqual([
      'setting-enable_glass',
      'setting-floating_playback_sidebar',
      'setting-open_apps_in_new_tab',
      'setting-enable_custom_context_menu',
      'setting-developer_mode',
    ])
  })

  it("saves a change to the account's settings for the app it is in", async () => {
    api.mockResolvedValueOnce({})
    inStore(<GeneralForCinema />)
    const developer = screen.getByRole('switch', { name: 'Developer mode' })
    const was = developer.getAttribute('aria-checked') === 'true'

    fireEvent.click(developer)

    await vi.waitFor(() => expect(api).toHaveBeenCalledWith('/settings', 'PATCH', expect.objectContaining({
      body: { settings: { developer_mode: !was }, app: 'cinema' },
    })))
    await vi.waitFor(() => expect(developer.getAttribute('aria-checked')).toBe(String(!was)))
  })

  it('puts the control back when the save fails', async () => {
    api.mockRejectedValueOnce(new Error('500'))
    inStore(<GeneralForCinema />)
    const newTab = screen.getByRole('switch', { name: 'Open other Cardinal apps in a new tab' })
    const was = newTab.getAttribute('aria-checked')

    fireEvent.click(newTab)

    await vi.waitFor(() => expect(api).toHaveBeenCalled())
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(newTab.getAttribute('aria-checked')).toBe(was)
  })
})

describe('the shared Keyboard Shortcuts tab', () => {
  afterEach(cleanup)

  it("lists the account's bindings with the set and the single-key option", () => {
    inStore(<Shortcuts />)

    expect(screen.getByRole('switch', { name: 'Single-key shortcuts' })).toBeTruthy()
    expect(within(screen.getByTestId('shortcut-rows')).getAllByRole('listitem').length).toBeGreaterThan(0)
    expect(screen.getByRole('button', { name: 'Keys for Open settings' })).toBeTruthy()
  })
})

