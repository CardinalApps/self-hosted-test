import { test, expect, loginAsGuest } from '@cardinalapps/e2e-helpers'

import {
  BACKUP_NAME,
  RESET_DELETE_AT,
  config,
  enableCloudBackups,
  gotoCloudServices,
  openStatusDrawer,
  pretendCloudLoggedIn,
  status,
  stubBackups,
  trackReset,
} from './fixtures'

/*
 * Resetting a backup, which returns the server to never having had one. It is the only action in
 * the status drawer that cannot be undone, so it is gated behind typing the backup's own name and
 * it says which of the two removals is about to happen.
 *
 * Nothing here asserts on user-facing copy — localization is coming — so the structure, the data
 * attributes and the request traffic are what these read.
 */

test(
  'Reset sits with the other actions on the backup, marked as the dangerous one',
  { tag: '@journey:secure-backups-reset' },
  async ({ page }) => {
    await enableCloudBackups(page)
    await stubBackups(page)

    await loginAsGuest(page)
    await gotoCloudServices(page)
    await openStatusDrawer(page)

    const statusCard = page.locator('.backup-status-drawer .drawer-section')
      .first()
      .locator('.card')
      .filter({ has: page.locator('[data-testid="secure-backups-status-details"]') })

    const reset = statusCard.locator('[data-testid="secure-backups-reset"]')

    await expect(reset).toBeEnabled({ timeout: 5_000 })

    // The design system's own danger treatment rather than a colour this page invented
    await expect(reset).toHaveClass(/danger/)
  },
)

test(
  'a run already going leaves no reset to ask for',
  { tag: '@journey:secure-backups-reset' },
  async ({ page }) => {
    await enableCloudBackups(page)
    await stubBackups(page, {
      status: status({ currentJob: { jobId: 'job-1', type: 'cloud_backup', status: 'running', completedTasks: 1, totalTasks: 10, errorMessage: null, completedAt: null } }),
    })

    await loginAsGuest(page)
    await gotoCloudServices(page)
    await openStatusDrawer(page)

    await expect(
      page.locator('.backup-status-drawer [data-testid="secure-backups-reset"]'),
    ).toBeDisabled({ timeout: 5_000 })
  },
)

test(
  'confirming without the typed name fires no reset request',
  { tag: '@journey:secure-backups-reset' },
  async ({ page }) => {
    await enableCloudBackups(page)
    await stubBackups(page)

    const resets = await trackReset(page)

    await loginAsGuest(page)
    await gotoCloudServices(page)
    await openStatusDrawer(page)

    await page.click('.backup-status-drawer [data-testid="secure-backups-reset"]')
    await expect(page.locator('[data-testid="confirm-confirm"]')).toBeVisible({ timeout: 10_000 })

    await page.click('[data-testid="confirm-confirm"]')

    // The dialogue stays open on a failed gate, which is the signal nothing was sent
    await expect(page.locator('[data-testid="confirm-confirm"]')).toBeVisible({ timeout: 5_000 })
    expect(resets).toHaveLength(0)
  },
)

test(
  'the dialogue warns about the grace period and the reset goes through once named',
  { tag: '@journey:secure-backups-reset' },
  async ({ page }) => {
    await enableCloudBackups(page)
    await stubBackups(page)

    const resets = await trackReset(page)

    await loginAsGuest(page)
    await gotoCloudServices(page)
    await openStatusDrawer(page)

    await page.click('.backup-status-drawer [data-testid="secure-backups-reset"]')

    const warning = page.locator('[data-testid="secure-backups-reset-warning"]')

    await expect(warning).toBeVisible({ timeout: 10_000 })
    await expect(warning).toHaveAttribute('data-branch', 'scheduled')

    // What goes now and what goes later are both stated, as separate claims
    await expect(warning.locator('[data-testid="secure-backups-reset-local"]')).toBeVisible()
    await expect(warning.locator('[data-testid="secure-backups-reset-grace"]')).toBeVisible()

    await page.fill('[data-testid="confirm-input"]', BACKUP_NAME)
    await page.click('[data-testid="confirm-confirm"]')

    await expect.poll(() => resets.length, { timeout: 10_000 }).toBe(1)
    expect(resets[0]).toContain('/reset')
  },
)

// The kit is the only way back into data that outlives the key this server is about to drop
test(
  'only an encrypted backup is warned about needing the recovery kit',
  { tag: '@journey:secure-backups-reset' },
  async ({ page }) => {
    await enableCloudBackups(page)
    await stubBackups(page, {
      configs: [config({ encrypted: true })],
      status: status({ encrypted: true, rootKeyPresent: true }),
    })

    await loginAsGuest(page)
    await gotoCloudServices(page)
    await openStatusDrawer(page)

    await page.click('.backup-status-drawer [data-testid="secure-backups-reset"]')

    const warning = page.locator('[data-testid="secure-backups-reset-warning"]')

    await expect(warning).toHaveAttribute('data-encrypted', 'true', { timeout: 10_000 })
    await expect(warning.locator('[data-testid="secure-backups-reset-kit"]')).toBeVisible()
  },
)

test(
  'an unencrypted backup is not warned about a recovery kit it never had',
  { tag: '@journey:secure-backups-reset' },
  async ({ page }) => {
    await enableCloudBackups(page)
    await stubBackups(page)

    await loginAsGuest(page)
    await gotoCloudServices(page)
    await openStatusDrawer(page)

    await page.click('.backup-status-drawer [data-testid="secure-backups-reset"]')

    const warning = page.locator('[data-testid="secure-backups-reset-warning"]')

    await expect(warning).toBeVisible({ timeout: 10_000 })
    await expect(warning.locator('[data-testid="secure-backups-reset-kit"]')).toHaveCount(0)
  },
)

test(
  'a backup that never stored anything is told everything goes at once',
  { tag: '@journey:secure-backups-reset' },
  async ({ page }) => {
    await enableCloudBackups(page)
    await stubBackups(page, {
      configs: [config({ encrypted: true, lastRunAt: null, lastSnapshotAt: null })],
      status: status({ encrypted: true, lastRunAt: null, lastSnapshotAt: null }),
    })

    await loginAsGuest(page)
    await gotoCloudServices(page)
    await openStatusDrawer(page)

    await page.click('.backup-status-drawer [data-testid="secure-backups-reset"]')

    const warning = page.locator('[data-testid="secure-backups-reset-warning"]')

    await expect(warning).toHaveAttribute('data-branch', 'immediate', { timeout: 10_000 })
    await expect(warning.locator('[data-testid="secure-backups-reset-immediate"]')).toBeVisible()

    // Nothing is waiting out a grace period, so neither the wait nor the kit is mentioned
    await expect(warning.locator('[data-testid="secure-backups-reset-grace"]')).toHaveCount(0)
    await expect(warning.locator('[data-testid="secure-backups-reset-kit"]')).toHaveCount(0)
  },
)

test(
  'a scheduled reset reports the date the cloud gave back',
  { tag: '@journey:secure-backups-reset' },
  async ({ page }) => {
    await enableCloudBackups(page)
    await stubBackups(page)
    await trackReset(page)

    await loginAsGuest(page)
    await gotoCloudServices(page)
    await openStatusDrawer(page)

    await page.click('.backup-status-drawer [data-testid="secure-backups-reset"]')
    await page.fill('[data-testid="confirm-input"]', BACKUP_NAME)
    await page.click('[data-testid="confirm-confirm"]')

    const scheduled = page.locator('[data-testid="secure-backups-reset-scheduled"]')

    await expect(scheduled).toBeVisible({ timeout: 10_000 })

    // The date is the service's own, carried rather than recomputed from a retention window here
    await expect(scheduled).toHaveAttribute('data-delete-at', RESET_DELETE_AT)

    // Deleting it sooner is the portal's job, so the way there is offered with the date
    await expect(page.locator('[data-testid="secure-backups-reset-portal"]')).toBeVisible()
  },
)

test(
  'a finished reset closes the drawer and puts the card back to creating one',
  { tag: '@journey:secure-backups-reset' },
  async ({ page }) => {
    await enableCloudBackups(page)
    await stubBackups(page)
    await trackReset(page)

    await loginAsGuest(page)
    await gotoCloudServices(page)
    await pretendCloudLoggedIn(page)
    await openStatusDrawer(page)

    await page.click('.backup-status-drawer [data-testid="secure-backups-reset"]')
    await page.fill('[data-testid="confirm-input"]', BACKUP_NAME)
    await page.click('[data-testid="confirm-confirm"]')

    await page.click('[data-testid="secure-backups-reset-done"]')

    await expect(page.locator('.backup-status-drawer')).toHaveCount(0, { timeout: 10_000 })

    // The creation flow is back, and the actions that only exist for a saved backup are gone
    await expect(page.locator('[data-testid="secure-backups-setup"]')).toBeVisible({ timeout: 10_000 })
    await expect(page.locator('[data-testid="secure-backups-configure"]')).toHaveCount(0)
    await expect(page.locator('[data-testid="secure-backups-restore"]')).toHaveCount(0)

    /* Down to the two rows a server with no backup has: the summary of the one that was reset away
       is gone, and so is the date of its last run. */
    const rows = page.locator('[data-testid="secure-backups-card-status"] li')

    await expect(rows).toHaveCount(2)
    await expect(rows.nth(1)).not.toContainText('2026')
  },
)

test(
  'an immediate reset closes the drawer with no date to report',
  { tag: '@journey:secure-backups-reset' },
  async ({ page }) => {
    await enableCloudBackups(page)
    await stubBackups(page, {
      configs: [config({ lastRunAt: null, lastSnapshotAt: null })],
      status: status({ lastRunAt: null, lastSnapshotAt: null }),
    })

    await trackReset(page, { httpStatus: 201, body: { outcome: 'immediate', deleteAt: null } })

    await loginAsGuest(page)
    await gotoCloudServices(page)
    await openStatusDrawer(page)

    await page.click('.backup-status-drawer [data-testid="secure-backups-reset"]')
    await page.fill('[data-testid="confirm-input"]', BACKUP_NAME)
    await page.click('[data-testid="confirm-confirm"]')

    await expect(page.locator('.backup-status-drawer')).toHaveCount(0, { timeout: 10_000 })

    // Nothing is waiting anywhere, so there is no date and no notice to dismiss
    await expect(page.locator('[data-testid="secure-backups-reset-scheduled"]')).toHaveCount(0)
  },
)

/* The Media Server writes only after the cloud has agreed, so a refusal means the backup is still
   there — and the drawer has to keep showing it rather than closing on a reset that never happened. */
test(
  'a refused reset keeps the drawer, the backup and the card exactly as they were',
  { tag: '@journey:secure-backups-reset' },
  async ({ page }) => {
    await enableCloudBackups(page)
    await stubBackups(page)

    await trackReset(page, { httpStatus: 502, body: { message: 'The backup service is unreachable' } })

    await loginAsGuest(page)
    await gotoCloudServices(page)
    await openStatusDrawer(page)

    await page.click('.backup-status-drawer [data-testid="secure-backups-reset"]')
    await page.fill('[data-testid="confirm-input"]', BACKUP_NAME)
    await page.click('[data-testid="confirm-confirm"]')

    await expect(
      page.locator('[data-testid="secure-backups-reset-error"]'),
    ).toBeVisible({ timeout: 10_000 })

    await expect(page.locator('.backup-status-drawer')).toBeVisible()
    await expect(page.locator('[data-testid="secure-backups-reset"]')).toBeEnabled()

    // Nothing was deleted, so the card behind the drawer still has its saved backup
    await expect(page.locator('[data-testid="secure-backups-configure"]')).toBeVisible()
    await expect(page.locator('[data-testid="secure-backups-card-status"] li')).toHaveCount(6)
  },
)
