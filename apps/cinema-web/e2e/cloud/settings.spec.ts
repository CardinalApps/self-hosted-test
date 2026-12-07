import { test, expect } from '@playwright/test'
import type { Page } from '@playwright/test'

import { openInApp, signInToDemo, standInForDemo } from './fixtures/demo'

/*
  The settings page: the ways to it and back, each tab at its own address, what it holds for Cinema,
  and that each change reaches the server the way the legacy panel sent it. Test ids, roles and
  requests only.
*/

const openFromMenu = async (page: Page) => {
  await page.getByTestId('user-menu-avatar').click()
  await page.getByTestId('user-menu-settings').click()
  await expect(page.getByTestId('settings-page')).toBeVisible()
}

const pathname = (page: Page) => new URL(page.url()).pathname

const settingsWrites = (demo: Awaited<ReturnType<typeof standInForDemo>>) => demo.to('/settings', 'PATCH')

// A reload restarts the gate, which goes back into the remembered demo or lists it to choose again.
const reloadIntoApp = async (page: Page) => {
  await page.reload()
  const avatar = page.getByTestId('user-menu-avatar')
  const demoRow = page.getByTestId('cloud-gate-demo-row')
  await expect(avatar.or(demoRow)).toBeVisible({ timeout: 20_000 })
  if (!(await avatar.isVisible())) {
    await expect(demoRow).toHaveAttribute('data-status', 'reachable', { timeout: 20_000 })
    await page.getByTestId('cloud-gate-demo').click()
    await expect(avatar).toBeVisible({ timeout: 20_000 })
  }
}

test.describe('settings page', () => {
  test('the user menu opens it at General, no nav tab is lit, and Back returns to the page before', async ({ page }) => {
    await standInForDemo(page)
    await signInToDemo(page)
    await openInApp(page, '/movies')
    await expect(page.getByTestId('library-page')).toBeVisible()

    await openFromMenu(page)
    expect(pathname(page)).toBe('/settings/general')
    await expect(page.getByTestId('settings-tab-general')).toHaveAttribute('aria-current', 'page')
    await expect(page.getByTestId('settings-tab-panel-general')).toBeVisible()
    await expect(page.getByTestId('app-nav').locator('[aria-current="page"]')).toHaveCount(0)

    await page.goBack()
    await expect(page.getByTestId('library-page')).toBeVisible()
    expect(pathname(page)).toBe('/movies')
  })

  test('the open-settings shortcut opens it, and pressing it again there adds no history', async ({ page }) => {
    await standInForDemo(page)
    await signInToDemo(page)
    await openInApp(page, '/history')
    await expect(page.getByTestId('history-page')).toBeVisible()

    await page.keyboard.press('ControlOrMeta+Comma')
    await expect(page.getByTestId('settings-tab-panel-general')).toBeVisible()
    expect(pathname(page)).toBe('/settings/general')
    const length = await page.evaluate(() => window.history.length)

    await page.locator('body').click({ position: { x: 5, y: 300 } })
    await page.keyboard.press('ControlOrMeta+Comma')
    await expect(page.getByTestId('settings-tab-panel-general')).toBeVisible()
    expect(await page.evaluate(() => window.history.length)).toBe(length)

    await page.goBack()
    await expect(page.getByTestId('history-page')).toBeVisible()
  })

  test('each tab has its own address, a tab change leaves Back for the page before, and a reload comes back to the tab', async ({ page }) => {
    await standInForDemo(page)
    await signInToDemo(page)
    await openInApp(page, '/tv')
    await expect(page.getByTestId('library-page')).toBeVisible()
    await openFromMenu(page)

    await page.getByTestId('settings-tab-keyboard-shortcuts').click()
    await expect(page.getByTestId('settings-tab-panel-keyboard-shortcuts')).toBeVisible()
    await expect(page.getByTestId('settings-tab-keyboard-shortcuts')).toHaveAttribute('aria-current', 'page')
    await expect(page.getByTestId('settings-tab-panel-general')).toHaveCount(0)
    expect(pathname(page)).toBe('/settings/keyboard-shortcuts')

    await reloadIntoApp(page)
    await expect(page.getByTestId('settings-tab-panel-keyboard-shortcuts')).toBeVisible()
    expect(pathname(page)).toBe('/settings/keyboard-shortcuts')

    await page.getByTestId('settings-tab-general').click()
    await expect(page.getByTestId('settings-tab-panel-general')).toBeVisible()
    expect(pathname(page)).toBe('/settings/general')
  })

  test('/settings goes to the first tab, and an unknown tab is not a page', async ({ page }) => {
    await standInForDemo(page)
    await signInToDemo(page)

    await openInApp(page, '/settings')
    await expect(page.getByTestId('settings-tab-panel-general')).toBeVisible()
    expect(pathname(page)).toBe('/settings/general')

    await openInApp(page, '/settings/theme')
    await expect(page.getByTestId('page-not-found')).toBeVisible()
    await expect(page.getByTestId('settings-page')).toHaveCount(0)
  })

  test('holds General and Keyboard Shortcuts only, with no appearance settings', async ({ page }) => {
    await standInForDemo(page)
    await signInToDemo(page)
    await openFromMenu(page)

    const tabs = page.getByTestId('settings-page').locator('[data-testid^="settings-tab-"]:not([data-testid^="settings-tab-panel"])')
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

    await page.getByTestId('nav-tab-movies').click()
    await expect(page.getByTestId('library-page')).toBeVisible()
    await page.locator('body').click({ position: { x: 5, y: 300 } })

    await page.keyboard.press('ControlOrMeta+Comma')
    await expect(page.getByTestId('library-page')).toBeVisible()
    await expect(page.getByTestId('settings-page')).toHaveCount(0)
    await page.keyboard.press('ControlOrMeta+Shift+KeyK')
    await expect(page.getByTestId('settings-tab-panel-general')).toBeVisible()
    expect(pathname(page)).toBe('/settings/general')
  })
})

test.describe('settings page on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 } })

  test('the tabs are a row above the settings, and each still has its address', async ({ page }) => {
    await standInForDemo(page)
    await signInToDemo(page)
    await openInApp(page, '/settings')

    const general = page.getByTestId('settings-tab-general')
    const shortcuts = page.getByTestId('settings-tab-keyboard-shortcuts')
    await expect(general).toBeVisible()
    await expect(shortcuts).toBeVisible()
    const [a, b] = [await general.boundingBox(), await shortcuts.boundingBox()]
    expect(Math.abs(a!.y - b!.y)).toBeLessThan(2)
    expect(a!.height).toBeGreaterThanOrEqual(44)

    await shortcuts.click()
    await expect(page.getByTestId('settings-tab-panel-keyboard-shortcuts')).toBeVisible()
    expect(pathname(page)).toBe('/settings/keyboard-shortcuts')
  })
})
