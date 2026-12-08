import { test, expect, loginAsGuest } from '@cardinalapps/e2e-helpers'

import {
  SNAPSHOTS,
  enableCloudBackups,
  gotoCloudServices,
  openRestoreDrawer,
  stubBackups,
} from './fixtures'

// `List` cannot put a testid on a row, so the per-row handle is the restore control inside it. The
// snapshot id rides on that control and the row order is read off it.

test(
  'the drawer lists one row per snapshot, newest first',
  { tag: '@journey:restore-cloud-backup' },
  async ({ page }) => {
    await enableCloudBackups(page)
    await stubBackups(page)

    await loginAsGuest(page)
    await gotoCloudServices(page)
    await openRestoreDrawer(page)

    const controls = page.locator('[data-testid="restore-snapshot"]')

    await expect(controls).toHaveCount(SNAPSHOTS.length, { timeout: 10_000 })

    // The fixture is deliberately out of order, so this is the drawer's sorting and not the server's
    await expect(controls.nth(0)).toHaveAttribute('data-snapshot-id', 'snap-newest')
    await expect(controls.nth(1)).toHaveAttribute('data-snapshot-id', 'snap-middle')
    await expect(controls.nth(2)).toHaveAttribute('data-snapshot-id', 'snap-oldest')
  },
)

test(
  'a backup with no snapshots yet shows the empty state and no rows',
  { tag: '@journey:restore-cloud-backup' },
  async ({ page }) => {
    await enableCloudBackups(page)
    await stubBackups(page, { snapshots: [] })

    await loginAsGuest(page)
    await gotoCloudServices(page)
    await openRestoreDrawer(page)

    await expect(page.locator('[data-testid="restore-snapshots-empty"]')).toBeVisible({ timeout: 10_000 })
    await expect(page.locator('[data-testid="restore-snapshot"]')).toHaveCount(0)
  },
)
