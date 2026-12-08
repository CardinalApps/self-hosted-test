import { test, expect, loginAsGuest } from '@cardinalapps/e2e-helpers'

import {
  chooseSelectValue,
  gotoCloudServices,
  openUptimeDrawer,
  pretendCloudLoggedIn,
  signOutOfCloud,
  stubUptime,
  toggleSwitch,
  uptimeFeature,
  UPTIME_ACKNOWLEDGED_AT,
  UPTIME_CHECKED_IN_AT,
  UPTIME_FAILED_AT,
  UPTIME_REFUSAL_MESSAGE,
} from './fixtures'

/*
 * The Uptime card: the switch that mints and revokes this server's credential with Cardinal Cloud,
 * and the two rows that report what the server itself says its check-ins are doing. Turning it on
 * and off is a call to the Media Server rather than a settings write, so what these read is the
 * request that went out and the state the server answered with.
 *
 * Nothing here asserts on user-facing copy — localization is coming — so the structure and the data
 * attributes are what these read.
 */

const CARD = '#uptime-card'

const STATUS = '[data-testid="uptime-card-status"]'

const LAST_SEEN = '[data-testid="uptime-card-last-seen"]'

const CHECK_IN = '[data-testid="uptime-check-in"]'

test(
  'the Uptime switch is locked for a session with no cloud login',
  { tag: '@journey:uptime-card' },
  async ({ page }) => {
    await signOutOfCloud(page)
    await stubUptime(page)

    await loginAsGuest(page)
    await gotoCloudServices(page)

    /* `ToggleSwitch` locks itself with a state class and a lock icon rather than the input's own
       disabled attribute, so the class is what says the switch is shut. */
    await expect(
      page.locator(`${CARD} label.toggle-switch.disabled`)
        .filter({ has: page.locator('input[name="enable-uptime"]') }),
    ).toBeVisible({ timeout: 10_000 })
  },
)

test(
  'a server whose check-ins are landing reports them on the card',
  { tag: '@journey:uptime-card' },
  async ({ page }) => {
    await stubUptime(page, { enabled: true })

    await loginAsGuest(page)
    await gotoCloudServices(page)

    await expect(page.locator(STATUS)).toHaveAttribute('data-state', 'ok', { timeout: 10_000 })

    // The acknowledged check-in is dated in its own row rather than folded into the status
    await expect(page.locator('[data-testid="uptime-card-last-seen"]')).toBeVisible()

    // Two rows and nothing else in this phase
    await expect(page.locator(`${CARD} .uptime-status li`)).toHaveCount(2)
  },
)

test(
  'a check-in that cannot reach the cloud is reported as a failure',
  { tag: '@journey:uptime-card' },
  async ({ page }) => {
    await stubUptime(page, {
      enabled: true,
      status: { lastError: { at: UPTIME_FAILED_AT, message: 'getaddrinfo ENOTFOUND' } },
    })

    await loginAsGuest(page)
    await gotoCloudServices(page)

    await expect(page.locator(STATUS)).toHaveAttribute('data-state', 'error', { timeout: 10_000 })
  },
)

test(
  'a server that has never been acknowledged is reported as waiting',
  { tag: '@journey:uptime-card' },
  async ({ page }) => {
    await stubUptime(page, {
      enabled: true,
      status: { lastAcknowledgedAt: null, lastError: null, nextPingAt: null },
    })

    await loginAsGuest(page)
    await gotoCloudServices(page)

    await expect(page.locator(STATUS)).toHaveAttribute('data-state', 'pending', { timeout: 10_000 })
  },
)

test(
  'a switched-off service says so without asking the server anything',
  { tag: '@journey:uptime-card' },
  async ({ page }) => {
    await stubUptime(page)

    await loginAsGuest(page)
    await gotoCloudServices(page)

    await expect(page.locator(STATUS)).toHaveAttribute('data-state', 'off', { timeout: 10_000 })
    await expect(page.locator('[data-testid="uptime-configure"]')).toHaveCount(0)

    // Nothing to check in with, so nothing offers to
    await expect(page.locator(CHECK_IN)).toHaveCount(0)
  },
)

test(
  'checking in by hand sends the check-in and dates the row from what came back',
  { tag: '@journey:uptime-card' },
  async ({ page }) => {
    const calls = await stubUptime(page, { enabled: true })

    await loginAsGuest(page)
    await gotoCloudServices(page)

    await expect(page.locator(LAST_SEEN)).toHaveAttribute('data-at', UPTIME_ACKNOWLEDGED_AT, { timeout: 10_000 })

    await page.click(CHECK_IN)

    await expect.poll(() => calls.checkIns.length, { timeout: 10_000 }).toBe(1)

    /* The button does not paint the row itself: the mutation drops the cached status and the row
       re-reads the newer one the server now answers with. */
    await expect(page.locator(LAST_SEEN)).toHaveAttribute('data-at', UPTIME_CHECKED_IN_AT, { timeout: 10_000 })
    await expect(page.locator(STATUS)).toHaveAttribute('data-state', 'ok')
  },
)

test(
  'turning Uptime on asks the server to mint the credential straight away',
  { tag: '@journey:uptime-card' },
  async ({ page }) => {
    const calls = await stubUptime(page)

    await loginAsGuest(page)
    await gotoCloudServices(page)
    await pretendCloudLoggedIn(page)

    await toggleSwitch(page, 'enable-uptime').click()

    await expect.poll(() => calls.enables.length, { timeout: 10_000 }).toBe(1)

    // The switch acts on its own: nothing is put in the way of it
    await expect(page.locator('[data-testid="confirm-confirm"]')).toHaveCount(0)

    /* The Media Server flips the setting itself once the mint lands, so the switch only moves after
       the settings are re-read. */
    await expect(
      page.locator(`${CARD} label.toggle-switch.enabled`)
        .filter({ has: page.locator('input[name="enable-uptime"]') }),
    ).toBeVisible({ timeout: 10_000 })

    await expect(page.locator('[data-testid="uptime-configure"]')).toBeVisible()
  },
)

test(
  'a mint refused for want of access leaves the switch on and the server queued',
  { tag: '@journey:uptime-card' },
  async ({ page }) => {
    const calls = await stubUptime(page, {
      enable: {
        httpStatus: 403,
        body: {
          statusCode: 403,
          code: 'service_access_required',
          message: UPTIME_REFUSAL_MESSAGE,
        },
      },
    })

    await loginAsGuest(page)
    await gotoCloudServices(page)
    await pretendCloudLoggedIn(page)

    await toggleSwitch(page, 'enable-uptime').click()

    await expect.poll(() => calls.enables.length, { timeout: 10_000 }).toBe(1)

    /* The refusal is the queue entry — the cloud files the request as it turns the attempt down —
       so the switch stays where the owner put it and the card says the server is waiting. */
    await expect(
      page.locator(`${CARD} label.toggle-switch.enabled`)
        .filter({ has: page.locator('input[name="enable-uptime"]') }),
    ).toBeVisible({ timeout: 10_000 })

    const note = page.locator(`${CARD} .access-note`)

    await expect(note).toBeVisible()
    await expect(note).toHaveCount(1)

    // The note is the app's own line about the wait, not the server's words repeated back
    await expect(note).not.toContainText(UPTIME_REFUSAL_MESSAGE)
  },
)

/*
 * The wait outlives the session it started in: the credential is minted with a cloud token that
 * expires in minutes, so a server left on with nothing to check in with says so on its own, whatever
 * the grants happen to read.
 */
test(
  'a server that is on with no credential reports the wait rather than a missing check-in',
  { tag: '@journey:uptime-card' },
  async ({ page }) => {
    const calls = await stubUptime(page, {
      enabled: true,
      status: { awaitingAccess: true, lastAcknowledgedAt: null, lastError: null, nextPingAt: null },
    })

    await loginAsGuest(page)
    await gotoCloudServices(page)
    await pretendCloudLoggedIn(page)

    await expect(page.locator(STATUS)).toHaveAttribute('data-state', 'awaiting-access', { timeout: 10_000 })

    // The server's own state is the queue entry here; the grants have never heard of this account
    await expect(page.locator(`${CARD} .access-note`)).toBeVisible()

    expect(calls.enables).toHaveLength(0)
  },
)

// Only the account's grant coming through is the cue: a request still queued is not one
test(
  'a server waiting on access asks for nothing while the request is still queued',
  { tag: '@journey:uptime-card' },
  async ({ page }) => {
    const calls = await stubUptime(page, {
      enabled: true,
      status: { awaitingAccess: true, lastAcknowledgedAt: null, lastError: null, nextPingAt: null },
      features: [uptimeFeature('pending')],
    })

    await loginAsGuest(page)
    await gotoCloudServices(page)
    await pretendCloudLoggedIn(page)

    await expect(page.locator(STATUS)).toHaveAttribute('data-state', 'awaiting-access', { timeout: 10_000 })

    await page.waitForTimeout(1_000)

    expect(calls.enables).toHaveLength(0)
  },
)

/*
 * The completion the server cannot do for itself: minting needs a cloud token that has not expired,
 * and the browser is the only place one is. So the card finishes the enable once the grant reads
 * through, without the owner touching the switch again.
 */
test(
  'a granted account has the card finish the enable the server could not',
  { tag: '@journey:uptime-card' },
  async ({ page }) => {
    const calls = await stubUptime(page, {
      enabled: true,
      status: { awaitingAccess: true, lastAcknowledgedAt: null, lastError: null, nextPingAt: null },
      features: [uptimeFeature('approved')],
    })

    await loginAsGuest(page)
    await gotoCloudServices(page)
    await pretendCloudLoggedIn(page)

    await expect.poll(() => calls.enables.length, { timeout: 15_000 }).toBe(1)

    // The credential is the server's now, so the rows report the check-ins rather than the wait
    await expect(page.locator(STATUS)).toHaveAttribute('data-state', 'ok', { timeout: 10_000 })
    await expect(page.locator(`${CARD} .access-note`)).toHaveCount(0)

    // Once per wait: the status the card re-reads has moved on, and nothing asks again
    await page.waitForTimeout(1_000)
    expect(calls.enables).toHaveLength(1)
  },
)

// An open feature grants every account, so the same completion happens with no approval on file
test(
  'an open feature has the card finish the enable without an approval of its own',
  { tag: '@journey:uptime-card' },
  async ({ page }) => {
    const calls = await stubUptime(page, {
      enabled: true,
      status: { awaitingAccess: true, lastAcknowledgedAt: null, lastError: null, nextPingAt: null },
      features: [uptimeFeature('none', 'open')],
    })

    await loginAsGuest(page)
    await gotoCloudServices(page)
    await pretendCloudLoggedIn(page)

    await expect.poll(() => calls.enables.length, { timeout: 15_000 }).toBe(1)
    await expect(page.locator(STATUS)).toHaveAttribute('data-state', 'ok', { timeout: 10_000 })
  },
)

test(
  'a server the cloud has queued says so on a fresh visit',
  { tag: '@journey:uptime-card' },
  async ({ page }) => {
    await stubUptime(page, { enabled: true, features: [uptimeFeature('pending')] })

    await loginAsGuest(page)
    await gotoCloudServices(page)
    await pretendCloudLoggedIn(page)

    await expect(page.locator(`${CARD} .access-note`)).toBeVisible({ timeout: 10_000 })
  },
)

test(
  'turning Uptime off asks the server to stop, and withdraws the queue entry',
  { tag: '@journey:uptime-card' },
  async ({ page }) => {
    const calls = await stubUptime(page, { enabled: true, features: [uptimeFeature('pending')] })

    await loginAsGuest(page)
    await gotoCloudServices(page)
    await pretendCloudLoggedIn(page)

    await expect(page.locator(`${CARD} .access-note`)).toBeVisible({ timeout: 10_000 })

    await toggleSwitch(page, 'enable-uptime').click()

    await expect.poll(() => calls.disables.length, { timeout: 10_000 }).toBe(1)
    await expect(page.locator('[data-testid="confirm-confirm"]')).toHaveCount(0)

    // Nobody is waiting on this server any more, so nothing is left claiming otherwise
    await expect.poll(() => calls.retractions, { timeout: 10_000 }).toEqual([['uptime']])
    await expect(page.locator(`${CARD} .access-note`)).toHaveCount(0)

    await expect(page.locator(STATUS)).toHaveAttribute('data-state', 'off', { timeout: 10_000 })
    await expect(page.locator('[data-testid="uptime-configure"]')).toHaveCount(0)
  },
)

test(
  'the drawer writes each Uptime setting as it is chosen',
  { tag: '@journey:uptime-configure' },
  async ({ page }) => {
    const calls = await stubUptime(page, {
      enabled: true,
      settings: {
        uptime_ping_interval: '1m',
        uptime_grace_period: '5m',
        uptime_recovery_email: true,
      },
    })

    const writes = calls.settings

    await loginAsGuest(page)
    await gotoCloudServices(page)
    await openUptimeDrawer(page)

    await chooseSelectValue(page, 'uptime_ping_interval', '5m')
    await expect.poll(() => writes.length, { timeout: 10_000 }).toBe(1)
    expect(writes[0]).toEqual({ uptime_ping_interval: '5m' })

    await chooseSelectValue(page, 'uptime_grace_period', '30m')
    await expect.poll(() => writes.length, { timeout: 10_000 }).toBe(2)
    expect(writes[1]).toEqual({ uptime_grace_period: '30m' })

    await page.locator('.configure-uptime-drawer')
      .locator('.toggle-switch-box:has(input[name="uptime_recovery_email"]) label.toggle-switch')
      .click()

    await expect.poll(() => writes.length, { timeout: 10_000 }).toBe(3)
    expect(writes[2]).toEqual({ uptime_recovery_email: false })
  },
)
