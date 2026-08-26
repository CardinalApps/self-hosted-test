import { test, expect, loginAsGuest } from '@cardinalapps/e2e-helpers'

import {
  enableCloudBackups,
  gotoCloudServices,
  openCreateScheduleForm,
  stubBackups,
  toggleSwitch,
} from './fixtures'

/*
 * The creation form inside the Configure drawer. No backup exists in any of these, which is the
 * only state that renders the form rather than a summary of what was already saved.
 *
 * Nothing here asserts on user-facing copy — localization is coming — so the structure, the
 * measurements and the data attributes are what these read.
 */

const REFUSAL = {
  httpStatus: 403,
  body: { code: 'service_access_required', message: 'service_access_required' },
}

async function openForm(page): Promise<void> {
  await enableCloudBackups(page)
  await stubBackups(page, { configs: [] })

  await loginAsGuest(page)
  await gotoCloudServices(page)
  await openCreateScheduleForm(page)
}

test(
  'the form asks for a schedule without asking for a name',
  { tag: '@journey:configure-secure-backups' },
  async ({ page }) => {
    await openForm(page)

    // A server backs itself up once, so there is nothing a name would tell apart
    await expect(page.locator('#secure-backups-name')).toHaveCount(0)

    // Setting up is offered straight away rather than waiting on a field to be filled in
    await expect(page.locator('[data-testid="secure-backups-setup-submit"]')).toBeEnabled({ timeout: 5_000 })
  },
)

test(
  'the schedule dropdowns keep their width when opened',
  { tag: '@journey:configure-secure-backups' },
  async ({ page }) => {
    await openForm(page)

    for (const name of ['scheduleEvery', 'scheduleUnit']) {
      const select = page.locator(`.schedule-sentence .custom-select[data-name="${name}"]`)

      const closed = await select.boundingBox()
      await select.locator('.typing-area').click()
      await expect(select.locator('.options')).toBeVisible({ timeout: 5_000 })
      const opened = await select.boundingBox()

      // `noGrow` pins the trigger and the popout alike; a rounding-width drift is not a widening
      expect(Math.abs(opened.width - closed.width)).toBeLessThan(1)
    }
  },
)

test(
  'the run time preview stays put when automatic timing is switched off',
  { tag: '@journey:configure-secure-backups' },
  async ({ page }) => {
    await openForm(page)

    const description = page.locator('.auto-time .toggle-switch-box .description')

    await expect(description).toBeVisible({ timeout: 5_000 })
    const whileOn = await description.innerText()

    await toggleSwitch(page, 'automatic-backup-time').click()

    await expect(description).toBeVisible()
    expect(await description.innerText()).toBe(whileOn)
  },
)

test(
  'the library selector is the switcher the app header uses',
  { tag: '@journey:configure-secure-backups' },
  async ({ page }) => {
    await openForm(page)

    await expect(
      page.locator('.configure-secure-backups-drawer .library-switcher .custom-select[data-name="library-context"]'),
    ).toBeVisible({ timeout: 5_000 })
  },
)

test(
  'bringing your own storage reveals a locked provider list',
  { tag: '@journey:configure-secure-backups' },
  async ({ page }) => {
    await openForm(page)

    await expect(page.locator('input[name="destination-cardinal"]')).toBeChecked()
    await expect(page.locator('[data-testid="secure-backups-own-storage-providers"]')).toHaveCount(0)

    await toggleSwitch(page, 'destination-own-storage').click()

    const providers = page.locator('[data-testid="secure-backups-own-storage-providers"]')

    await expect(providers).toBeVisible({ timeout: 5_000 })
    // The one provider on offer is a placeholder, so it has to stay unswitchable
    await expect(providers.locator('label.toggle-switch.disabled')).toHaveCount(1)
  },
)

test(
  'the long term storage note links out to the help guide',
  { tag: '@journey:configure-secure-backups' },
  async ({ page }) => {
    await openForm(page)

    const link = page.locator('.toggle-switch-box:has(input[name="long-term-storage"]) .description a')

    await expect(link).toHaveAttribute('href', /\/guides\/cloud-services\/secure-backups/)
    await expect(link).toHaveAttribute('target', '_blank')
  },
)

test(
  'switching encryption on opens a modal that carries the warning',
  { tag: '@journey:configure-secure-backups' },
  async ({ page }) => {
    await openForm(page)

    await toggleSwitch(page, 'end-to-end-encryption').click()

    await expect(page.locator('.modal-center')).toBeVisible({ timeout: 5_000 })
    // Grey, not a warning colour — the copy carries the weight
    await expect(page.locator('.modal-center .alert.neutral')).toBeVisible()
    await expect(page.locator('.modal-center .alert.warning')).toHaveCount(0)
  },
)

test(
  'a confirmed passphrase closes the modal and arms encryption',
  { tag: '@journey:configure-secure-backups' },
  async ({ page }) => {
    await openForm(page)

    await toggleSwitch(page, 'end-to-end-encryption').click()
    await expect(page.locator('.modal-center')).toBeVisible({ timeout: 5_000 })

    // A mismatch is caught in the modal rather than waiting for the form to be submitted
    await page.fill('#secure-backups-passphrase', 'a-long-enough-passphrase')
    await page.fill('#secure-backups-passphrase-confirm', 'something-else')
    await page.click('[data-testid="secure-backups-passphrase-save"]')

    await expect(page.locator('.modal-center .alert.error')).toBeVisible({ timeout: 5_000 })

    await page.fill('#secure-backups-passphrase-confirm', 'a-long-enough-passphrase')
    await page.click('[data-testid="secure-backups-passphrase-save"]')

    await expect(page.locator('.modal-center')).toHaveCount(0, { timeout: 5_000 })
    await expect(page.locator('input[name="end-to-end-encryption"]')).toBeChecked()
  },
)

test(
  'cancelling the passphrase modal leaves encryption off',
  { tag: '@journey:configure-secure-backups' },
  async ({ page }) => {
    await openForm(page)

    await toggleSwitch(page, 'end-to-end-encryption').click()
    await expect(page.locator('.modal-center')).toBeVisible({ timeout: 5_000 })

    await page.keyboard.press('Escape')

    await expect(page.locator('.modal-center')).toHaveCount(0, { timeout: 5_000 })
    await expect(page.locator('input[name="end-to-end-encryption"]')).not.toBeChecked()
  },
)

test(
  'a refused set-up raises a toast as well as the queued note',
  { tag: '@journey:configure-secure-backups' },
  async ({ page }) => {
    await enableCloudBackups(page)
    await stubBackups(page, { configs: [], create: REFUSAL })

    await loginAsGuest(page)
    await gotoCloudServices(page)
    await openCreateScheduleForm(page)

    await page.click('[data-testid="secure-backups-setup-submit"]')

    /* The note explains the queue for as long as the drawer is open; the toast is what says the
       refusal happened just now, which is the part a set-up attempt has to announce. */
    await expect(page.locator('.toast[data-type="warning"]')).toBeVisible({ timeout: 10_000 })
    await expect(page.locator('.configure-secure-backups-drawer .access-note')).toBeVisible()
  },
)
