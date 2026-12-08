import { test, expect, loginAsGuest } from '@cardinalapps/e2e-helpers'

import {
  BACKUP_NAME,
  config,
  enableCloudBackups,
  gotoCloudServices,
  openRestoreDrawer,
  status,
  stubBackups,
} from './fixtures'

const PASSPHRASE = 'correct horse battery staple'

// A key already on this server covers the restore, so the field only exists when there is none.

test(
  'an encrypted backup with no local key asks for the passphrase and sends it',
  { tag: '@journey:restore-cloud-backup' },
  async ({ page }) => {
    await enableCloudBackups(page)
    await stubBackups(page, {
      configs: [config({ encrypted: true })],
      status: status({ encrypted: true, rootKeyPresent: false }),
    })

    await loginAsGuest(page)
    await gotoCloudServices(page)
    await openRestoreDrawer(page)

    await expect(page.locator('[data-testid="restore-passphrase"]')).toBeVisible({ timeout: 10_000 })
    await page.fill('[data-testid="restore-passphrase"]', PASSPHRASE)

    await page.locator('[data-testid="restore-snapshot"]').nth(0).click()

    const restoreRequest = page.waitForRequest(
      (req) => req.url().includes('/restore') && req.method() === 'POST',
      { timeout: 10_000 },
    )

    await page.fill('[data-testid="confirm-input"]', BACKUP_NAME)
    await page.click('[data-testid="confirm-confirm"]')

    const body = (await restoreRequest).postDataJSON() as { passphrase?: string }
    expect(body.passphrase).toBe(PASSPHRASE)
  },
)

test(
  'an encrypted backup with the key on this server never renders the passphrase field',
  { tag: '@journey:restore-cloud-backup' },
  async ({ page }) => {
    await enableCloudBackups(page)
    await stubBackups(page, {
      configs: [config({ encrypted: true })],
      status: status({ encrypted: true, rootKeyPresent: true }),
    })

    await loginAsGuest(page)
    await gotoCloudServices(page)
    await openRestoreDrawer(page)

    await expect(page.locator('[data-testid="restore-snapshot"]').nth(0)).toBeVisible({ timeout: 10_000 })
    await expect(page.locator('[data-testid="restore-passphrase"]')).toHaveCount(0)
  },
)

test(
  'an unencrypted backup never renders the passphrase field',
  { tag: '@journey:restore-cloud-backup' },
  async ({ page }) => {
    await enableCloudBackups(page)
    await stubBackups(page)

    await loginAsGuest(page)
    await gotoCloudServices(page)
    await openRestoreDrawer(page)

    await expect(page.locator('[data-testid="restore-snapshot"]').nth(0)).toBeVisible({ timeout: 10_000 })
    await expect(page.locator('[data-testid="restore-passphrase"]')).toHaveCount(0)
  },
)

test(
  'a refused passphrase reports against the field and keeps what was typed',
  { tag: '@journey:restore-cloud-backup' },
  async ({ page }) => {
    await enableCloudBackups(page)
    await stubBackups(page, {
      configs: [config({ encrypted: true })],
      status: status({ encrypted: true, rootKeyPresent: false }),
      restore: { httpStatus: 400, body: { code: 'wrong_passphrase' } },
    })

    await loginAsGuest(page)
    await gotoCloudServices(page)
    await openRestoreDrawer(page)

    await page.fill('[data-testid="restore-passphrase"]', PASSPHRASE)
    await page.locator('[data-testid="restore-snapshot"]').nth(0).click()
    await page.fill('[data-testid="confirm-input"]', BACKUP_NAME)
    await page.click('[data-testid="confirm-confirm"]')

    await expect(page.locator('[data-testid="restore-passphrase-error"]')).toBeVisible({ timeout: 10_000 })
    await expect(page.locator('[data-testid="restore-passphrase"]')).toHaveValue(PASSPHRASE)
  },
)
