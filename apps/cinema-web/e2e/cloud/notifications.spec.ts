import { test, expect } from '@playwright/test'

import { CINEMA_USER, notification, signInToDemo, standInForDemo } from './fixtures/demo'
import { manyMovies } from './fixtures/media'

/*
  Notifications in the header, as the legacy header's ticker and drawer gave every app: the bell
  shows while something is unread, opens the history, and a new one arrives over the server's
  events stream without a reload. Every built-in role holds Notifications.Read; its absence is
  covered by ui's unit test.
*/

test.describe('header notifications', () => {
  test('an unread notification marks the bell, and the popout lists the history', async ({ page }) => {
    const demo = await standInForDemo(page, { user: CINEMA_USER, notifications: [notification('n-old', { read: true, minutesAgo: 600 }), notification('n-new')] })
    await signInToDemo(page)

    const bell = page.getByTestId('header-notifications')
    await expect(bell).toBeVisible()
    await expect(bell).toHaveAttribute('data-unread', '1')
    await expect(bell.locator('[data-slot="header-mark"]')).toBeVisible()
    expect(demo.to('/notifications', 'GET')[0].query.get('unreadOnly')).toBe('true')

    await bell.click()
    const popout = page.getByTestId('header-notifications-popover')
    await expect(popout).toBeVisible()
    const rows = popout.getByTestId('header-notification')
    await expect(rows).toHaveCount(2)
    await expect(rows.nth(0)).not.toHaveAttribute('data-read', /.*/)
    await expect(rows.nth(1)).toHaveAttribute('data-read', 'true')
  })

  test('with nothing unread the bell is not shown', async ({ page }) => {
    const demo = await standInForDemo(page, { notifications: [notification('n-old', { read: true })] })
    await signInToDemo(page)

    await expect(page.getByTestId('watch-now-page')).toBeVisible()
    await expect.poll(() => demo.to('/notifications', 'GET').length).toBeGreaterThan(0)
    await expect(page.getByTestId('header-notifications')).toHaveCount(0)
  })

  test('one created while the app is open arrives over the events stream', async ({ page }) => {
    const demo = await standInForDemo(page)
    await signInToDemo(page)
    await expect.poll(() => demo.to('/notifications', 'GET').length).toBeGreaterThan(0)
    await expect(page.getByTestId('header-notifications')).toHaveCount(0)
    const subscribed = demo.to('/events/subscribe').length

    demo.notify(notification('n-live', { minutesAgo: 0 }))

    await expect(page.getByTestId('header-notifications')).toHaveAttribute('data-unread', '1', { timeout: 15_000 })
    expect(demo.to('/events/subscribe').length).toBeGreaterThan(subscribed)
    await expect(page.locator('[data-slot="toast"]').filter({ has: page.locator('[data-slot="toast-action"]') })).toBeVisible()
  })

  test('reading one in a new tab marks it read, as the legacy drawer did', async ({ page, context }) => {
    await context.route('https://media-server-demo.cardinalapps.io/admin/**', (route) => route.fulfill({ status: 200, contentType: 'text/html', body: '<title>admin</title>' }))
    const demo = await standInForDemo(page, { settings: { open_apps_in_new_tab: true }, notifications: [notification('n-new')] })
    await signInToDemo(page)

    await page.getByTestId('header-notifications').click()
    const row = page.getByTestId('header-notifications-popover').getByTestId('header-notification').locator('a')
    await expect(row).toHaveAttribute('target', '_blank')
    await expect(row).toHaveAttribute('href', /\/admin\//)

    const [opened] = await Promise.all([context.waitForEvent('page'), row.click()])
    await opened.close()

    await expect.poll(() => demo.to('/notifications/n-new', 'PATCH').length).toBe(1)
    expect(demo.to('/notifications/n-new', 'PATCH')[0].body).toEqual({ read: true })
    await expect(page.getByTestId('header-notifications')).toHaveAttribute('data-unread', '0')
    await expect(page.getByTestId('header-notifications-popover')).toBeVisible()
  })

  test('without the new-tab setting a notification opens in this tab', async ({ page }) => {
    await standInForDemo(page, { settings: { open_apps_in_new_tab: false }, notifications: [notification('n-new')] })
    await signInToDemo(page)

    await page.getByTestId('header-notifications').click()
    const row = page.getByTestId('header-notifications-popover').getByTestId('header-notification').locator('a')
    await expect(row).toHaveAttribute('href', /\/admin\//)
    await expect(row).not.toHaveAttribute('target', /.*/)
  })

  test('Mark all as read sends the legacy request', async ({ page }) => {
    const demo = await standInForDemo(page, { notifications: [notification('n-1', { minutesAgo: 9 }), notification('n-2')] })
    await signInToDemo(page)

    await page.getByTestId('header-notifications').click()
    await page.getByTestId('header-notifications-mark-all').click()

    await expect.poll(() => demo.to('/notifications/read-all', 'POST').length).toBe(1)
    await expect(page.getByTestId('header-notifications-popover').locator('[data-testid="header-notification"]:not([data-read])')).toHaveCount(0)
  })

  test('the three controls sit together at the header\'s end, and fit a phone', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await standInForDemo(page, { media: manyMovies(), notifications: [notification('n-new')] })
    await signInToDemo(page)
    await page.getByTestId('nav-tab-movies').click()
    await expect(page.getByTestId('library-grid')).toBeVisible()

    const libraries = await page.getByTestId('header-libraries').boundingBox()
    const bell = await page.getByTestId('header-notifications').boundingBox()
    const avatar = await page.getByTestId('user-menu-avatar').boundingBox()
    expect(libraries!.x + libraries!.width).toBeLessThanOrEqual(bell!.x + 1)
    expect(bell!.x + bell!.width).toBeLessThanOrEqual(avatar!.x + 1)
    expect(avatar!.x + avatar!.width).toBeLessThanOrEqual(390)
    const mark = await page.locator('[data-slot="app-header"]').boundingBox()
    expect(mark!.x + mark!.width).toBeLessThanOrEqual(libraries!.x)

    await page.mouse.wheel(0, 1200)
    await expect(page.getByTestId('header-notifications')).not.toBeInViewport()
    await expect(page.getByTestId('app-nav')).toBeInViewport()
  })
})
