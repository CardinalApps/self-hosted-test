import { test, expect } from '@playwright/test'
import type { Page } from '@playwright/test'

import { signInToDemo, standInForDemo } from './fixtures/demo'

/*
  The settings panel: what it holds for Cinema, the ways it opens and closes, and that each change
  reaches the server the way the legacy panel sent it. Test ids, roles and requests only.
*/

const openFromMenu = async (page: Page) => {
  await page.getByTestId('user-menu-avatar').click()
  await page.getByTestId('user-menu-settings').click()
  await expect(page.getByTestId('settings-panel')).toBeVisible()
}

const settingsWrites = (demo: Awaited<ReturnType<typeof standInForDemo>>) => demo.to('/settings', 'PATCH')

test.describe('settings panel', () => {
  test('opens from the user menu, and Esc closes it and gives focus back to the menu', async ({ page }) => {
    await standInForDemo(page)
    await signInToDemo(page)

    await openFromMenu(page)
    await expect(page.getByTestId('settings-tab-general')).toBeFocused()

    await page.keyboard.press('Escape')
    await expect(page.getByTestId('settings-panel')).toHaveCount(0)
    await expect(page.getByTestId('user-menu-avatar')).toBeFocused()
  })

  test('opens from the open-settings shortcut', async ({ page }) => {
    await standInForDemo(page)
    await signInToDemo(page)

    await page.keyboard.press('ControlOrMeta+Comma')
    await expect(page.getByTestId('settings-panel')).toBeVisible()
  })

  test('holds General and Keyboard Shortcuts only, with no appearance settings', async ({ page }) => {
    await standInForDemo(page)
    await signInToDemo(page)
    await openFromMenu(page)

    const tabs = page.getByTestId('settings-panel').getByRole('tab')
    await expect(tabs).toHaveCount(2)
    await expect(page.getByTestId('settings-tab-general')).toBeVisible()
    await expect(page.getByTestId('settings-tab-keyboard-shortcuts')).toBeVisible()
    await expect(page.getByTestId('settings-tab-theme')).toHaveCount(0)
    await expect(page.locator('[data-testid^="settings-tab-cinema"]')).toHaveCount(0)

    const general = page.getByTestId('settings-tab-panel-general')
    await expect(general.getByTestId('setting-open_apps_in_new_tab')).toBeVisible()
    await expect(general.getByTestId('setting-developer_mode')).toBeVisible()
    for (const retired of ['enable_glass', 'floating_playback_sidebar', 'enable_custom_context_menu', 'theme', 'accent_color']) {
      await expect(page.getByTestId(`setting-${retired}`)).toHaveCount(0)
    }
  })

  test('a change is saved to the server and the control shows it', async ({ page }) => {
    const demo = await standInForDemo(page, { settings: { developer_mode: false } })
    await signInToDemo(page)
    await openFromMenu(page)

    const developer = page.getByTestId('setting-developer_mode')
    await expect(developer).toHaveAttribute('aria-checked', 'false')
    await developer.click()

    await expect.poll(() => settingsWrites(demo).map((each) => each.body)).toEqual([
      { settings: { developer_mode: true }, app: 'cinema' },
    ])
    await expect(developer).toHaveAttribute('aria-checked', 'true')
    await expect(page.getByTestId('developer-tools')).toBeVisible()
  })

  test('a failed save says so and the control goes back', async ({ page }) => {
    const demo = await standInForDemo(page, {
      settings: { open_apps_in_new_tab: true },
      override: ({ path, method }) => (path === '/api/v1/settings' && method === 'PATCH' ? { status: 500, body: {} } : undefined),
    })
    await signInToDemo(page)
    await openFromMenu(page)

    const newTab = page.getByTestId('setting-open_apps_in_new_tab')
    await expect(newTab).toHaveAttribute('aria-checked', 'true')
    await newTab.click()

    await expect.poll(() => settingsWrites(demo).length).toBe(1)
    await expect(page.locator('[data-slot="toast"][data-tone="bad"]')).toHaveCount(1)
    await expect(newTab).toHaveAttribute('aria-checked', 'true')
  })

  test('the user menu links to the other apps in a new tab, as the setting says', async ({ page }) => {
    await standInForDemo(page, { settings: { open_apps_in_new_tab: true } })
    await signInToDemo(page)

    await page.getByTestId('user-menu-avatar').click()
    await expect(page.getByTestId('user-menu-app-music')).toHaveAttribute('target', '_blank')
    await page.keyboard.press('Escape')

    await openFromMenu(page)
    await page.getByTestId('setting-open_apps_in_new_tab').click()
    await expect(page.getByTestId('setting-open_apps_in_new_tab')).toHaveAttribute('aria-checked', 'false')
    await page.keyboard.press('Escape')

    await page.getByTestId('user-menu-avatar').click()
    await expect(page.getByTestId('user-menu-app-music')).not.toHaveAttribute('target', '_blank')
  })

  test('a new key combination for Open settings opens it', async ({ page }) => {
    const demo = await standInForDemo(page)
    await signInToDemo(page)
    await openFromMenu(page)
    await page.getByTestId('settings-tab-keyboard-shortcuts').click()

    // The Default set's first binding is Open settings
    await page.getByTestId('shortcut-keys-0').click()
    await page.keyboard.press('ControlOrMeta+Shift+KeyK')

    await expect.poll(() => settingsWrites(demo).length).toBeGreaterThan(0)
    const saved = settingsWrites(demo).at(-1)!.body as { settings: { shortcut_set: string, custom_shortcut_sets: { bindings: { keys: string, action: string }[] }[] }, app: string }
    expect(saved.app).toBe('cinema')
    expect(saved.settings.shortcut_set).toMatch(/^custom:/)
    expect(saved.settings.custom_shortcut_sets[0].bindings[0].keys).toBe('mod+shift+k')

    await page.keyboard.press('Escape')
    await expect(page.getByTestId('settings-panel')).toHaveCount(0)
    await page.locator('body').click({ position: { x: 5, y: 300 } })

    await page.keyboard.press('ControlOrMeta+Comma')
    await expect(page.getByTestId('settings-panel')).toHaveCount(0)
    await page.keyboard.press('ControlOrMeta+Shift+KeyK')
    await expect(page.getByTestId('settings-panel')).toBeVisible()
  })

  test('/settings is not a page', async ({ page }) => {
    await standInForDemo(page)
    await signInToDemo(page)
    await page.evaluate(() => {
      window.history.pushState({}, '', '/settings')
      window.dispatchEvent(new PopStateEvent('popstate'))
    })

    await expect(page.getByTestId('page-not-found')).toBeVisible()
  })
})
