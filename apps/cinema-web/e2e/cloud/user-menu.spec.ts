import { test, expect } from '@playwright/test'

import { signInToDemo, standInForDemo } from './fixtures/demo'

/*
  The user menu's ways back into the gate (Fire TV §3.16, F-093): Who's watching?, Switch server and
  Log out. These run against whatever stands behind the avatar today, so they stay live while the
  shell replaces the placeholder. Test ids and roles only.
*/

test.describe('user menu', () => {
  test("Who's watching? on the demo goes back to the server list", async ({ page }) => {
    await standInForDemo(page)
    await signInToDemo(page)

    await page.getByTestId('user-menu-avatar').click()
    await page.getByTestId('user-menu-whos-watching').click()

    await expect(page.getByTestId('cloud-gate-list')).toBeVisible()
    await expect(page.getByTestId('cloud-gate-demo-row')).toHaveAttribute('data-current', '')
  })

  test('Switch server goes back to the server list with the demo marked current', async ({ page }) => {
    await standInForDemo(page)
    await signInToDemo(page)

    await page.getByTestId('user-menu-avatar').click()
    await page.getByTestId('user-menu-switch-server').click()

    await expect(page.getByTestId('cloud-gate-list')).toBeVisible()
    await expect(page.getByTestId('cloud-gate-demo-row')).toHaveAttribute('data-current', '')
  })

  test('Log out ends the server session and reloads into the gate', async ({ page }) => {
    const demo = await standInForDemo(page)
    await signInToDemo(page)

    await page.getByTestId('user-menu-avatar').click()
    await Promise.all([
      page.waitForEvent('framenavigated'),
      page.getByTestId('user-menu-log-out').click(),
    ])

    await expect.poll(() => demo.to('/auth/logout', 'POST').length).toBeGreaterThan(0)
  })

  test.fixme('Log out on the demo lands on the server list', async ({ page }) => {
    // Open question for Brian: today the restarted gate re-opens the remembered demo as its public
    // account, so Log out looks like it did nothing. Un-fixme (account lane) once that is decided.
    await standInForDemo(page)
    await signInToDemo(page)

    await page.getByTestId('user-menu-avatar').click()
    await page.getByTestId('user-menu-log-out').click()

    await expect(page.getByTestId('cloud-gate-list')).toBeVisible({ timeout: 20_000 })
    await expect(page.getByTestId('user-menu-avatar')).toHaveCount(0)
  })

  test('the menu shows the account, server, connection and about sections', async ({ page }) => {
    await standInForDemo(page)
    await signInToDemo(page)

    await page.getByTestId('user-menu-avatar').click()
    await expect(page.getByTestId('user-menu')).toBeVisible()
    for (const section of ['user-menu-account', 'user-menu-server', 'user-menu-connection', 'user-menu-about']) {
      await expect(page.getByTestId(section)).toBeVisible()
    }
    await expect(page.getByTestId('user-menu-connection')).toHaveAttribute('data-secure', 'true')
    await expect(page.getByTestId('user-menu-connection')).toHaveAttribute('data-route', 'local')
    await expect(page.getByTestId('user-menu-kiosk')).toHaveCount(0)
    await expect(page.getByTestId('user-menu-log-in-cardinal')).toBeVisible()

    await page.keyboard.press('Escape')
    await expect(page.getByTestId('user-menu')).toHaveCount(0)
  })

  test('a kiosk server says so under its instance', async ({ page }) => {
    await standInForDemo(page, { kioskMode: true })
    await signInToDemo(page)

    await page.getByTestId('user-menu-avatar').click()
    await expect(page.getByTestId('user-menu-kiosk')).toBeVisible()
  })

  test('Log in with Cardinal opens the sign-in popup over the app', async ({ page }) => {
    await standInForDemo(page)
    await signInToDemo(page)

    await page.getByTestId('user-menu-avatar').click()
    const [popup] = await Promise.all([
      page.waitForEvent('popup'),
      page.getByTestId('user-menu-log-in-cardinal').click(),
    ])
    expect(popup).toBeTruthy()
    await expect(page.getByTestId('app-shell')).toBeVisible()
  })
})
