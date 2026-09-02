import { test, expect, loginAsGuest } from '@cardinalapps/e2e-helpers'

import { enableCloudBackups, gotoCloudServices, signOutOfCloud, stubBackups } from './fixtures'

// Guest is a local-IDP session, so `cloudLoggedIn` never settles true and the Secure Backups
// switch stays disabled. That is the state this asserts — the card still has to render.

test(
  'the page renders every cloud service card',
  { tag: '@journey:view-cloud-services' },
  async ({ page }) => {
    await loginAsGuest(page)
    await gotoCloudServices(page)

    await expect(page.locator('#secure-backups-card')).toBeVisible({ timeout: 10_000 })
    await expect(page.locator('#uptime-card')).toBeVisible({ timeout: 10_000 })

    // Only Secure Backups and Uptime carry an id of their own; all four share the card class
    await expect(page.locator('.cloud-service-card')).toHaveCount(4, { timeout: 10_000 })
  },
)

test(
  'the Secure Backups switch is disabled for a session with no cloud login',
  { tag: '@journey:view-cloud-services' },
  async ({ page }) => {
    await signOutOfCloud(page)

    await loginAsGuest(page)
    await gotoCloudServices(page)

    /* `ToggleSwitch` locks itself with a state class and a lock icon rather than the input's own
       disabled attribute, so the class is what says the switch is shut. */
    await expect(
      page.locator('#secure-backups-card label.toggle-switch.disabled')
        .filter({ has: page.locator('input[name="enable-cloud-backups"]') }),
    ).toBeVisible({ timeout: 10_000 })
  },
)

test(
  'a backup that exists puts two ways in on the card footer',
  { tag: '@journey:view-cloud-services' },
  async ({ page }) => {
    await enableCloudBackups(page)
    await stubBackups(page)

    await loginAsGuest(page)
    await gotoCloudServices(page)

    await expect(page.locator('[data-testid="secure-backups-configure"]')).toBeVisible({ timeout: 10_000 })
    await expect(page.locator('[data-testid="secure-backups-restore"]')).toBeVisible({ timeout: 10_000 })

    // Those two and nothing else: the backup's own actions are inside the drawer Configure opens
    await expect(page.locator('#secure-backups-card .card-buttons button')).toHaveCount(2)
    await expect(page.locator('[data-testid="secure-backups-back-up-now"]')).toHaveCount(0)
    await expect(page.locator('[data-testid="secure-backups-disable-schedule"]')).toHaveCount(0)

    // Creating a schedule is over once one exists, so that button is not one of the footer's
    await expect(page.locator('[data-testid="secure-backups-setup"]')).toHaveCount(0)
  },
)

test(
  'the card carries the summary of what the backup was set up to do',
  { tag: '@journey:view-cloud-services' },
  async ({ page }) => {
    await enableCloudBackups(page)
    await stubBackups(page)

    await loginAsGuest(page)
    await gotoCloudServices(page)

    const rows = page.locator('[data-testid="secure-backups-card-status"] li')

    /* Status and last backup, then the schedule, the destination, the long-term storage flag and
       the encryption choice that the Status drawer used to open with. */
    await expect(rows).toHaveCount(6, { timeout: 10_000 })
  },
)

test(
  'no backup yet leaves the footer without the backup actions',
  { tag: '@journey:view-cloud-services' },
  async ({ page }) => {
    await enableCloudBackups(page)
    await stubBackups(page, { configs: [] })

    await loginAsGuest(page)
    await gotoCloudServices(page)

    await expect(page.locator('[data-testid="secure-backups-card-status"]')).toBeVisible({ timeout: 10_000 })
    await expect(page.locator('[data-testid="secure-backups-card-status"] li')).toHaveCount(2)
    await expect(page.locator('[data-testid="secure-backups-restore"]')).toHaveCount(0)
    await expect(page.locator('[data-testid="secure-backups-configure"]')).toHaveCount(0)
    await expect(page.locator('[data-testid="secure-backups-back-up-now"]')).toHaveCount(0)
    await expect(page.locator('[data-testid="secure-backups-disable-schedule"]')).toHaveCount(0)
  },
)
