import { test, expect, loginAsGuest } from '@cardinalapps/e2e-helpers'

import { enableCloudBackups, gotoCloudServices, signOutOfCloud, stubBackups } from './fixtures'

// Guest is a local-IDP session, so `cloudLoggedIn` never settles true and the Secure Backups
// switch stays disabled. That is the state this asserts — the card still has to render.

test(
  'the page renders all three cloud service cards',
  { tag: '@journey:view-cloud-services' },
  async ({ page }) => {
    await loginAsGuest(page)
    await gotoCloudServices(page)

    await expect(page.locator('#secure-backups-card')).toBeVisible({ timeout: 10_000 })

    // Only Secure Backups carries an id of its own; the three share the card class
    await expect(page.locator('.cloud-service-card')).toHaveCount(3, { timeout: 10_000 })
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
  'a backup that exists puts Status and Restore in the card footer',
  { tag: '@journey:view-cloud-services' },
  async ({ page }) => {
    await enableCloudBackups(page)
    await stubBackups(page)

    await loginAsGuest(page)
    await gotoCloudServices(page)

    await expect(page.locator('[data-testid="secure-backups-status"]')).toBeVisible({ timeout: 10_000 })
    await expect(page.locator('[data-testid="secure-backups-restore"]')).toBeVisible({ timeout: 10_000 })

    // Creating a schedule is over once one exists, so that button is not one of the footer's two
    await expect(page.locator('[data-testid="secure-backups-setup"]')).toHaveCount(0)
  },
)

test(
  'no backup yet leaves the footer without Status or Restore buttons',
  { tag: '@journey:view-cloud-services' },
  async ({ page }) => {
    await enableCloudBackups(page)
    await stubBackups(page, { configs: [] })

    await loginAsGuest(page)
    await gotoCloudServices(page)

    await expect(page.locator('[data-testid="secure-backups-card-status"]')).toBeVisible({ timeout: 10_000 })
    await expect(page.locator('[data-testid="secure-backups-restore"]')).toHaveCount(0)
    await expect(page.locator('[data-testid="secure-backups-status"]')).toHaveCount(0)
  },
)
