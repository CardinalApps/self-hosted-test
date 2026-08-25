import { test, expect, loginAsGuest } from '@cardinalapps/e2e-helpers'

import {
  BACKUP_NAME,
  enableCloudBackups,
  gotoCloudServices,
  openRestoreDrawer,
  stubBackups,
} from './fixtures'

// Restoring is gated behind typing the backup's own name, so the value comes from the fixture
// config rather than from any copy on screen.

test(
  'confirming without the typed name fires no restore request',
  { tag: '@journey:restore-cloud-backup' },
  async ({ page }) => {
    await enableCloudBackups(page)
    await stubBackups(page)

    let restoreRequests = 0
    page.on('request', (req) => {
      if (req.method() === 'POST' && req.url().includes('/restore')) {
        restoreRequests += 1
      }
    })

    await loginAsGuest(page)
    await gotoCloudServices(page)
    await openRestoreDrawer(page)

    await page.locator('[data-testid="restore-snapshot"]').nth(0).click()
    await expect(page.locator('[data-testid="confirm-confirm"]')).toBeVisible({ timeout: 10_000 })

    await page.click('[data-testid="confirm-confirm"]')

    // The dialogue stays open on a failed gate, which is the signal nothing was sent
    await expect(page.locator('[data-testid="confirm-confirm"]')).toBeVisible({ timeout: 5_000 })
    expect(restoreRequests).toBe(0)
  },
)

test(
  'typing the backup name and confirming posts the picked snapshot exactly once',
  { tag: '@journey:restore-cloud-backup' },
  async ({ page }) => {
    await enableCloudBackups(page)
    await stubBackups(page)

    let restoreRequests = 0
    page.on('request', (req) => {
      if (req.method() === 'POST' && req.url().includes('/restore')) {
        restoreRequests += 1
      }
    })

    await loginAsGuest(page)
    await gotoCloudServices(page)
    await openRestoreDrawer(page)

    const control = page.locator('[data-testid="restore-snapshot"]').nth(1)
    const snapshotId = await control.getAttribute('data-snapshot-id')

    await control.click()

    const restoreRequest = page.waitForRequest(
      (req) => req.url().includes('/restore') && req.method() === 'POST',
      { timeout: 10_000 },
    )

    await page.fill('[data-testid="confirm-input"]', BACKUP_NAME)
    await page.click('[data-testid="confirm-confirm"]')

    const body = (await restoreRequest).postDataJSON() as { snapshotId?: string }
    expect(body.snapshotId).toBe(snapshotId)

    await expect.poll(() => restoreRequests, { timeout: 5_000 }).toBe(1)
  },
)
