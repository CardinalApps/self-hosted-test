import { test, expect, loginAsGuest } from '@cardinalapps/e2e-helpers'

import {
  captureConfigPatches,
  captureSettingsWrites,
  enableCloudBackups,
  gotoCloudServices,
  job,
  openStatusDrawer,
  status,
  stubBackups,
  toggleSwitch,
} from './fixtures'

/*
 * The Status drawer, which the card's Configure button offers once a backup exists. It holds what
 * the last run did, the actions that change it and the section switches — the summary of the saved
 * backup is on the card, and the creation form lives in its own drawer.
 *
 * Nothing here asserts on user-facing copy — localization is coming — so the structure, the
 * measurements and the data attributes are what these read.
 */

test(
  'Configure opens the status drawer over a saved backup',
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

    // Creating a schedule is done; this drawer never carries the form
    await expect(drawer.locator('.secure-backups-setup-form')).toHaveCount(0)
  },
)

test(
  'the drawer opens on the status rather than on a summary of the setup',
  { tag: '@journey:secure-backups-status' },
  async ({ page }) => {
    await enableCloudBackups(page)
    await stubBackups(page)

    await loginAsGuest(page)
    await gotoCloudServices(page)
    await openStatusDrawer(page)

    const drawer = page.locator('.backup-status-drawer')

    await expect(
      drawer.locator('.drawer-section').first().locator('[data-testid="secure-backups-status-details"]'),
    ).toBeVisible({ timeout: 5_000 })

    // The schedule, the destination and the rest of the summary are the card's rows now
    await expect(drawer.locator('.item-list')).toHaveCount(3)
  },
)

test(
  'the actions on the backup sit with the status they act on',
  { tag: '@journey:secure-backups-status' },
  async ({ page }) => {
    await enableCloudBackups(page)
    await stubBackups(page)

    await loginAsGuest(page)
    await gotoCloudServices(page)
    await openStatusDrawer(page)

    /* Inside the status card itself, not merely inside the section: the two have to read as part
       of the status box rather than as something sitting under it. */
    const statusCard = page.locator('.backup-status-drawer .drawer-section')
      .first()
      .locator('.card')
      .filter({ has: page.locator('[data-testid="secure-backups-status-details"]') })

    await expect(statusCard.locator('[data-testid="secure-backups-back-up-now"]')).toBeEnabled({ timeout: 5_000 })
    await expect(statusCard.locator('[data-testid="secure-backups-disable-schedule"]')).toBeEnabled()

    // The way back is only offered once the schedule is off
    await expect(statusCard.locator('[data-testid="secure-backups-resume-schedule"]')).toHaveCount(0)
  },
)

test(
  'a run already going leaves no second one to ask for',
  { tag: '@journey:secure-backups-status' },
  async ({ page }) => {
    await enableCloudBackups(page)
    await stubBackups(page, { status: status({ currentJob: job({ type: 'cloud_backup', totalTasks: 10 }) }) })

    await loginAsGuest(page)
    await gotoCloudServices(page)
    await openStatusDrawer(page)

    await expect(
      page.locator('.backup-status-drawer [data-testid="secure-backups-back-up-now"]'),
    ).toBeDisabled({ timeout: 5_000 })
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
