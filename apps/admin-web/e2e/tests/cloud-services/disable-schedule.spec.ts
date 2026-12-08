import { test, expect, loginAsGuest } from '@cardinalapps/e2e-helpers'

import {
  config,
  enableCloudBackups,
  gotoCloudServices,
  openStatusDrawer,
  stubBackups,
  trackConfigChanges,
} from './fixtures'

/*
 * Stopping and resuming a saved backup's scheduled runs, which the status drawer offers next to
 * running one by hand. Switching the schedule off is not a deletion and not a sign-out: the backup,
 * its snapshots and the restore path all stay exactly where they were.
 *
 * Nothing here asserts on user-facing copy — localization is coming — so the structure and the data
 * attributes are what these read.
 */

test(
  'switching the schedule off asks for that change and nothing else',
  { tag: '@journey:secure-backups-schedule-switch' },
  async ({ page }) => {
    await enableCloudBackups(page)
    await stubBackups(page)

    const patches = await trackConfigChanges(page)

    await loginAsGuest(page)
    await gotoCloudServices(page)
    await openStatusDrawer(page)

    await page.click('.backup-status-drawer [data-testid="secure-backups-disable-schedule"]')

    await expect.poll(() => patches.length, { timeout: 10_000 }).toBe(1)
    expect(patches[0]).toEqual({ enabled: false })
  },
)

test(
  'a stopped schedule keeps the backup, its summary and the way back',
  { tag: '@journey:secure-backups-schedule-switch' },
  async ({ page }) => {
    await enableCloudBackups(page)
    await stubBackups(page)

    await trackConfigChanges(page)

    await loginAsGuest(page)
    await gotoCloudServices(page)
    await openStatusDrawer(page)

    const drawer = page.locator('.backup-status-drawer')

    await drawer.locator('[data-testid="secure-backups-disable-schedule"]').click()

    // The offer flips to the way back, which is the whole of the disabled state's affordance
    await expect(drawer.locator('[data-testid="secure-backups-resume-schedule"]')).toBeVisible({ timeout: 10_000 })
    await expect(drawer.locator('[data-testid="secure-backups-disable-schedule"]')).toHaveCount(0)

    // Running one by hand is not what was switched off
    await expect(drawer.locator('[data-testid="secure-backups-back-up-now"]')).toBeEnabled()

    // Nothing was deleted, so the card's summary and the restore path are untouched behind the drawer
    await expect(page.locator('[data-testid="secure-backups-card-status"] li')).toHaveCount(6)
    await expect(page.locator('[data-testid="secure-backups-restore"]')).toBeVisible()
  },
)

test(
  'resuming asks for the schedule back',
  { tag: '@journey:secure-backups-schedule-switch' },
  async ({ page }) => {
    await enableCloudBackups(page)
    await stubBackups(page, { configs: [config({ enabled: false, nextRunAt: null })] })

    const patches = await trackConfigChanges(page, config({ enabled: false, nextRunAt: null }))

    await loginAsGuest(page)
    await gotoCloudServices(page)
    await openStatusDrawer(page)

    const drawer = page.locator('.backup-status-drawer')

    await drawer.locator('[data-testid="secure-backups-resume-schedule"]').click()

    await expect.poll(() => patches.length, { timeout: 10_000 }).toBe(1)
    expect(patches[0]).toEqual({ enabled: true })

    await expect(drawer.locator('[data-testid="secure-backups-disable-schedule"]')).toBeVisible({ timeout: 10_000 })
  },
)
