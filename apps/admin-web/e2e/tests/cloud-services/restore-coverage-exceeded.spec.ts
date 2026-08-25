import { test, expect, loginAsGuest } from '@cardinalapps/e2e-helpers'

import {
  BACKUP_NAME,
  enableCloudBackups,
  gotoCloudServices,
  openRestoreDrawer,
  stubBackups,
} from './fixtures'

// The backup service marks its own refusals with `refused` and names the reason in its own field.

async function refuse(page, body: unknown, httpStatus = 403): Promise<void> {
  await enableCloudBackups(page)
  await stubBackups(page, { restore: { httpStatus, body } })

  await loginAsGuest(page)
  await gotoCloudServices(page)
  await openRestoreDrawer(page)

  await page.locator('[data-testid="restore-snapshot"]').nth(0).click()
  await page.fill('[data-testid="confirm-input"]', BACKUP_NAME)
  await page.click('[data-testid="confirm-confirm"]')
}

test(
  'a refused restore names the remedy and links into the account portal',
  { tag: '@journey:restore-cloud-backup' },
  async ({ page }) => {
    let restoreRequests = 0
    page.on('request', (req) => {
      if (req.method() === 'POST' && req.url().includes('/restore')) {
        restoreRequests += 1
      }
    })

    await refuse(page, { error: 'refused', reason: 'no_coverage' })

    await expect(page.locator('[data-testid="restore-error-coverage"]')).toBeVisible({ timeout: 10_000 })

    const link = page.locator('[data-testid="restore-portal-link"]')

    await expect(link).toBeVisible({ timeout: 10_000 })
    await expect(link).toHaveAttribute('href', /\/account\/backups$/)

    // Nothing retries on its own, so the one attempt stays the only one
    await page.waitForTimeout(1_500)
    expect(restoreRequests).toBe(1)
  },
)

test(
  'an ungranted account reads as queued rather than as a failure',
  { tag: '@journey:restore-cloud-backup' },
  async ({ page }) => {
    await refuse(page, { statusCode: 403, message: 'queued', code: 'service_access_required' })

    await expect(page.locator('[data-testid="restore-queued"]')).toBeVisible({ timeout: 10_000 })
    await expect(page.locator('[data-testid="restore-error-generic"]')).toHaveCount(0)
  },
)

test(
  'any other refusal falls back to the generic failure and leaves the drawer open',
  { tag: '@journey:restore-cloud-backup' },
  async ({ page }) => {
    await refuse(page, { error: 'refused', reason: 'suspended' }, 409)

    await expect(page.locator('[data-testid="restore-error-generic"]')).toBeVisible({ timeout: 10_000 })
    await expect(page.locator('.restore-secure-backups-drawer')).toBeVisible()
  },
)
