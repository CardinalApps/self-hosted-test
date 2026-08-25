import { test, expect, loginAsGuest } from '@cardinalapps/e2e-helpers'

import {
  captureConfigPatches,
  captureSettingsWrites,
  enableCloudBackups,
  gotoCloudServices,
  openStatusDrawer,
  stubBackups,
  toggleSwitch,
} from './fixtures'

/*
 * The Status drawer, which the card offers once a backup exists. It holds what the saved schedule
 * is, what the last run did, and the section switches — the creation form lives in its own drawer
 * and is not reachable from here.
 *
 * Nothing here asserts on user-facing copy — localization is coming — so the structure, the
 * measurements and the data attributes are what these read.
 */

test(
  'the card opens the status drawer over a saved backup',
  { tag: '@journey:secure-backups-status' },
  async ({ page }) => {
    await enableCloudBackups(page)
    await stubBackups(page)

    await loginAsGuest(page)
    await gotoCloudServices(page)
    await openStatusDrawer(page)

    const drawer = page.locator('.backup-status-drawer')

    // The regular width, unlike the creation drawer that has a whole form to hold
    await expect(page.locator('.drawer-pane.backup-status-drawer.width-m')).toBeVisible({ timeout: 5_000 })

    await expect(drawer.locator('[data-testid="secure-backups-status-details"]')).toBeVisible()
    await expect(drawer.locator('[data-testid="secure-backups-music-status"]')).toBeVisible()
    await expect(drawer.locator('[data-testid="secure-backups-photos-status"]')).toBeVisible()
    await expect(drawer.locator('[data-testid="secure-backups-back-up-now"]')).toBeVisible()

    // Creating a schedule is done; this drawer never carries the form
    await expect(drawer.locator('.secure-backups-setup-form')).toHaveCount(0)
  },
)

test(
  'switching a section on writes the setting and mirrors it onto the backup',
  { tag: '@journey:secure-backups-status' },
  async ({ page }) => {
    await enableCloudBackups(page, { enable_cloud_backups_music: false })
    await stubBackups(page)

    const settingsWrites = await captureSettingsWrites(page)
    const configPatches = await captureConfigPatches(page)

    await loginAsGuest(page)
    await gotoCloudServices(page)
    await openStatusDrawer(page)

    const music = page.locator('.backup-status-drawer input[name="enable-cloud-backups-music"]')

    await expect(music).not.toBeChecked()

    await toggleSwitch(page, 'enable-cloud-backups-music').click()

    await expect(music).toBeChecked({ timeout: 5_000 })

    /* Both writes, because they answer different readers: the switch reads the settings slice and
       the backup job reads the domains off the config. */
    await expect.poll(() => settingsWrites.length, { timeout: 5_000 }).toBeGreaterThan(0)
    await expect.poll(() => configPatches.length, { timeout: 5_000 }).toBeGreaterThan(0)

    expect(settingsWrites[0]).toMatchObject({ enable_cloud_backups_music: true })
    expect(configPatches[0]).toMatchObject({ sectionMusic: true })
  },
)
