import { test, expect, loginAsGuest } from '@cardinalapps/e2e-helpers'

import {
  BACKUP_NAME,
  enableCloudBackups,
  gotoCloudServices,
  job,
  openRestoreDrawer,
  status,
  stubBackups,
} from './fixtures'

/*
 * Progress comes off the backup's own status rather than the jobs slice's SSE map: that map is
 * keyed by a job's row id, and the backups status surface hands out the job UUID instead, so the
 * two cannot be joined. Reading the status also survives closing and reopening the drawer.
 */

test(
  'a running restore shows its progress and holds the restore controls shut',
  { tag: '@journey:restore-cloud-backup' },
  async ({ page }) => {
    await enableCloudBackups(page)
    await stubBackups(page, {
      status: status({
        currentJob: job({ type: 'cloud_restore', status: 'running', completedTasks: 75, totalTasks: 100 }),
      }),
    })

    await loginAsGuest(page)
    await gotoCloudServices(page)
    await openRestoreDrawer(page)

    const progress = page.locator('[data-testid="restore-progress"]')

    await expect(progress).toBeVisible({ timeout: 10_000 })
    await expect(progress).toContainText('75', { timeout: 10_000 })

    await expect(page.locator('[data-testid="restore-snapshot"]').nth(0)).toBeDisabled({ timeout: 10_000 })
  },
)

test(
  'no running job leaves the progress node off and the controls live',
  { tag: '@journey:restore-cloud-backup' },
  async ({ page }) => {
    await enableCloudBackups(page)
    await stubBackups(page)

    await loginAsGuest(page)
    await gotoCloudServices(page)
    await openRestoreDrawer(page)

    await expect(page.locator('[data-testid="restore-snapshot"]').nth(0)).toBeEnabled({ timeout: 10_000 })
    await expect(page.locator('[data-testid="restore-progress"]')).toHaveCount(0)
  },
)

test(
  'an accepted restore turns the drawer over to the progress state',
  { tag: '@journey:restore-cloud-backup' },
  async ({ page }) => {
    await enableCloudBackups(page)

    // The status only reports the run once it exists, so the stub answers idle until the restore
    let started = false

    await stubBackups(page)

    await page.unroute('**/api/v1/backups/*/status')
    await page.route('**/api/v1/backups/*/status', (route) => route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(started
        ? status({ currentJob: job({ completedTasks: 3, totalTasks: 10 }) })
        : status()),
    }))

    await page.unroute('**/api/v1/backups/*/restore')
    await page.route('**/api/v1/backups/*/restore', (route) => {
      started = true

      return route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify(job()),
      })
    })

    await loginAsGuest(page)
    await gotoCloudServices(page)
    await openRestoreDrawer(page)

    await page.locator('[data-testid="restore-snapshot"]').nth(0).click()
    await page.fill('[data-testid="confirm-input"]', BACKUP_NAME)
    await page.click('[data-testid="confirm-confirm"]')

    await expect(page.locator('[data-testid="restore-progress"]')).toBeVisible({ timeout: 15_000 })
  },
)
