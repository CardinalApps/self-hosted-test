import type { Page } from '@playwright/test'

import { test, expect } from '@cardinalapps/e2e-helpers'

import {
  REFUSALS,
  SHORTCODE,
  chooseRole,
  deleteSeededUsers,
  fillExpiry,
  gotoUsers,
  joinUrl,
  linkInvitation,
  openTab,
  stubInvitations,
  stubSeats,
} from './invitationStubs'

/*
 * The invitations card on the Users page and the "Invite Using a Link" tab of the drawer behind it.
 *
 * Managing invitations is owner-only, so these sign in as a seeded owner. Creating an invitation
 * runs on the owner's own Cardinal account, so every test that reaches the form seeds a cloud
 * session too. Nothing here asserts on user-facing copy — localization is coming — so the data
 * attributes, the request bodies and the structure are what these read.
 */

test.afterEach(deleteSeededUsers)

const FORM = '.create-invitation-link-form'
const LINK_TAB = '.manage-invitations .drawer-tab[data-index="1"]'

function liveRow(page: Page, invitationId: string) {
  return page.locator(`.item-list[data-name="invitations"] li:has([data-invitation-id="${invitationId}"])`)
}

function pastRow(page: Page, invitationId: string) {
  return page.locator(`.item-list[data-name="invitations-past"] li:has([data-invitation-id="${invitationId}"])`)
}

async function submit(page: Page): Promise<number> {
  const createResponse = page.waitForResponse(
    (res) => res.url().endsWith('/api/v1/invitations') && res.request().method() === 'POST',
    { timeout: 10_000 },
  )
  await page.click('[data-testid="invitation-create-submit"]')

  return (await createResponse).status()
}

test(
  'the role starts on one that can sign in to Cinema, and the hint follows the choice',
  { tag: '@journey:invite-cloud-user' },
  async ({ page }) => {
    await stubInvitations(page)

    await gotoUsers(page, { cloudSession: true })
    await openTab(page, 1)

    const hint = page.locator(`${FORM} [data-testid="invitation-role-hint"]`)

    // A default is set, so the form can never post without a role
    await expect(page.locator(`${FORM} input[type="hidden"][name="role"]`)).not.toHaveValue('')
    await expect(hint).toHaveAttribute('data-sign-ins', /CinemaApp\.Login/)
    await expect(page.locator(`${FORM} [data-testid="invitation-role-no-cinema"]`)).toHaveCount(0)

    // A role limited to one other app creates an account that can never use Cinema
    await chooseRole(page, FORM, 'music_user')

    await expect(hint).not.toHaveAttribute('data-sign-ins', /CinemaApp\.Login/)
    await expect(page.locator(`${FORM} [data-testid="invitation-role-no-cinema"]`)).toHaveCount(1)
  },
)

test(
  'generating an invitation posts the chosen role and puts the link on screen',
  { tag: '@journey:invite-cloud-user' },
  async ({ page }) => {
    const stub = await stubInvitations(page)

    await gotoUsers(page, { cloudSession: true })
    await openTab(page, 1)

    await chooseRole(page, FORM, 'administrator')
    await fillExpiry(page, 'invitation-link-expiration')

    expect(await submit(page)).toBe(201)

    expect(stub.creates).toHaveLength(1)
    expect(stub.creates[0].role).toBe('administrator')
    expect(typeof stub.creates[0].expiresAt).toBe('string')

    const generated = page.locator('[data-testid="invitation-generated-link"]')

    await expect(generated).toBeVisible({ timeout: 10_000 })
    await expect(generated).toHaveValue(joinUrl(SHORTCODE))

    await expect(liveRow(page, 'inv-e2e-1')).toBeVisible({ timeout: 10_000 })
    await expect(page.locator('[data-invitation-id="inv-e2e-1"]')).toHaveAttribute('data-status', 'active')
  },
)

test(
  'the expiry input is bounded in the form it reads, inside the cloud\'s window',
  { tag: '@journey:invite-cloud-user' },
  async ({ page }) => {
    await stubInvitations(page)

    await gotoUsers(page, { cloudSession: true })
    await openTab(page, 1)

    const input = page.locator('#invitation-link-expiration')
    const min = await input.getAttribute('min')
    const max = await input.getAttribute('max')
    const localDateTime = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/

    expect(min).toMatch(localDateTime)
    expect(max).toMatch(localDateTime)

    // Read back as local time, the way the browser reads them
    expect(new Date(min!).getTime()).toBeGreaterThan(Date.now() + 60 * 60 * 1000)
    expect(new Date(max!).getTime()).toBeLessThanOrEqual(Date.now() + 90 * 24 * 60 * 60 * 1000)
  },
)

test(
  'a refused create clears the earlier link, keeps the form, and says why without toasting',
  { tag: '@journey:invite-cloud-user' },
  async ({ page }) => {
    const stub = await stubInvitations(page)

    await gotoUsers(page, { cloudSession: true })
    await openTab(page, 1)

    await chooseRole(page, FORM, 'administrator')
    const expiry = await fillExpiry(page, 'invitation-link-expiration')

    expect(await submit(page)).toBe(201)
    await expect(page.locator('[data-testid="invitation-generated-link"]')).toBeVisible({ timeout: 10_000 })

    // Every refusal the owner can act on gets its own reason, and none of them is a toast
    for (const [reason, refusal] of Object.entries(REFUSALS)) {
      stub.refuseWith = refusal

      expect(await submit(page)).toBe(refusal.status)

      await expect(page.locator('[data-testid="invitation-refusal"]')).toHaveAttribute('data-reason', reason, { timeout: 10_000 })
      await expect(page.locator('[data-testid="invitation-generated-link"]')).toHaveCount(0)
      await expect(page.locator('.toaster .toast')).toHaveCount(0)
    }

    await expect(page.locator('.manage-invitations .drawer-tabs')).toHaveAttribute('data-active', '1')
    await expect(page.locator(`${FORM} input[type="hidden"][name="role"]`)).toHaveValue('administrator')
    await expect(page.locator('#invitation-link-expiration')).toHaveValue(expiry)

    // A success after a refusal takes the refusal away again
    stub.refuseWith = null

    expect(await submit(page)).toBe(201)
    await expect(page.locator('[data-testid="invitation-refusal"]')).toHaveCount(0)
    await expect(page.locator('[data-testid="invitation-generated-link"]')).toBeVisible({ timeout: 10_000 })
  },
)

test(
  'the owner role is not on offer in the role selector',
  { tag: '@journey:invite-cloud-user' },
  async ({ page }) => {
    await stubInvitations(page)

    await gotoUsers(page, { cloudSession: true })
    await openTab(page, 1)

    const select = page.locator(`${FORM} .custom-select[data-name="role"]`)

    await select.locator('.selected.upper').click()

    await expect(select.locator('.options')).toBeVisible({ timeout: 5_000 })
    await expect(select.locator('[value="owner"]')).toHaveCount(0)
  },
)

test(
  'an owner with no Cardinal session is told to sign in rather than offered a form that cannot work',
  { tag: '@journey:invite-cloud-user' },
  async ({ page }) => {
    const stub = await stubInvitations(page, [linkInvitation({ invitationId: 'inv-e2e-3' })])

    await gotoUsers(page)
    await openTab(page, 1)

    await expect(page.locator('[data-testid="invite-link-notice"]')).toHaveAttribute('data-state', 'signed_out')
    await expect(page.locator(FORM)).toHaveCount(0)
    await expect(page.locator('[data-testid="invitation-create-submit"]')).toHaveCount(0)

    // The history is still there to read
    await expect(liveRow(page, 'inv-e2e-3')).toBeVisible({ timeout: 10_000 })
    expect(stub.creates).toHaveLength(0)
  },
)

test(
  'only live rows offer copy and revoke, and only a row with a link offers copy',
  { tag: '@journey:invite-cloud-user' },
  async ({ page }) => {
    await stubInvitations(page, [
      linkInvitation({ invitationId: 'inv-active', status: 'active' }),
      linkInvitation({ invitationId: 'inv-bound', status: 'bound' }),
      // Callers without Invitations.Create are sent rows with the code and link left out
      linkInvitation({ invitationId: 'inv-no-link', status: 'active', url: undefined, shortcode: undefined }),
      linkInvitation({ invitationId: 'inv-claimed', status: 'claimed' }),
      linkInvitation({ invitationId: 'inv-expired', status: 'expired' }),
      linkInvitation({ invitationId: 'inv-revoked', status: 'revoked' }),
    ])

    await gotoUsers(page, { cloudSession: true })
    await openTab(page, 1)

    for (const id of ['inv-active', 'inv-bound']) {
      await expect(liveRow(page, id).locator('.list-control-copy')).toHaveCount(1)
      await expect(liveRow(page, id).locator('.list-control-revoke')).toHaveCount(1)
      await expect(liveRow(page, id).locator('.invitation-expiry')).toHaveCount(1)
    }

    await expect(liveRow(page, 'inv-no-link').locator('.list-control-copy')).toHaveCount(0)
    await expect(liveRow(page, 'inv-no-link').locator('.list-control-revoke')).toHaveCount(1)
    await expect(liveRow(page, 'inv-no-link').locator('a')).toHaveCount(0)

    // History is folded away until asked for, and nothing in it can be acted on
    const toggle = page.locator(`${LINK_TAB} [data-testid="invitations-past-toggle"]`)

    await expect(toggle).toHaveAttribute('data-count', '3')
    await expect(pastRow(page, 'inv-claimed')).toHaveCount(0)

    await toggle.click()

    for (const id of ['inv-claimed', 'inv-expired', 'inv-revoked']) {
      await expect(pastRow(page, id)).toBeVisible()
      await expect(pastRow(page, id).locator('.item-list-item-controls')).toHaveCount(0)
      await expect(pastRow(page, id).locator('.invitation-expiry')).toHaveCount(0)
    }
  },
)

test(
  'revoking an invitation keeps it in the history as revoked',
  { tag: '@journey:invite-cloud-user' },
  async ({ page }) => {
    const stub = await stubInvitations(page, [linkInvitation({ invitationId: 'inv-e2e-9' })])

    await gotoUsers(page, { cloudSession: true })
    await openTab(page, 1)

    await expect(liveRow(page, 'inv-e2e-9')).toBeVisible({ timeout: 10_000 })

    await liveRow(page, 'inv-e2e-9').locator('.list-control-revoke').click()

    const deleteRequest = page.waitForRequest(
      (req) => req.url().includes('/api/v1/invitations/inv-e2e-9') && req.method() === 'DELETE',
      { timeout: 10_000 },
    )
    await page.click('[data-testid="confirm-confirm"]')
    await deleteRequest

    expect(stub.revoked).toEqual(['inv-e2e-9'])

    await expect(liveRow(page, 'inv-e2e-9')).toHaveCount(0, { timeout: 10_000 })

    await page.locator(`${LINK_TAB} [data-testid="invitations-past-toggle"]`).click()

    await expect(pastRow(page, 'inv-e2e-9')).toBeVisible()
    await expect(pastRow(page, 'inv-e2e-9').locator('[data-invitation-id="inv-e2e-9"]'))
      .toHaveAttribute('data-status', 'revoked')
  },
)

test(
  'the drawer shows the seats, and warns when none is free',
  { tag: '@journey:invite-cloud-user' },
  async ({ page }) => {
    await stubInvitations(page)
    await stubSeats(page, { total: 3, used: 3 })

    await gotoUsers(page, { cloudSession: true })
    await openTab(page, 1)

    const seats = page.locator('[data-testid="invitation-seats"]')

    await expect(seats).toHaveAttribute('data-used', '3', { timeout: 10_000 })
    await expect(seats).toHaveAttribute('data-total', '3')
    await expect(seats).toHaveAttribute('data-full', 'true')
    await expect(seats.locator('.alert.warning')).toHaveCount(1)
  },
)

test(
  'a free seat raises no warning',
  { tag: '@journey:invite-cloud-user' },
  async ({ page }) => {
    await stubInvitations(page)
    await stubSeats(page, { total: 5, used: 2 })

    await gotoUsers(page, { cloudSession: true })
    await openTab(page, 1)

    const seats = page.locator('[data-testid="invitation-seats"]')

    await expect(seats).toHaveAttribute('data-full', 'false', { timeout: 10_000 })
    await expect(seats.locator('.alert.warning')).toHaveCount(0)
  },
)

test(
  'a refusal for want of a seat reads the seats again',
  { tag: '@journey:invite-cloud-user' },
  async ({ page }) => {
    const stub = await stubInvitations(page)
    const seats = await stubSeats(page, { total: 3, used: 2 })

    await gotoUsers(page, { cloudSession: true })
    await openTab(page, 1)

    await expect(page.locator('[data-testid="invitation-seats"]')).toHaveAttribute('data-full', 'false', { timeout: 10_000 })

    // Someone took the last seat after the drawer read them, so the server refuses the create
    const before = seats.requests
    seats.seats = { total: 3, used: 3 }
    stub.refuseWith = REFUSALS.no_seats_available

    await fillExpiry(page, 'invitation-link-expiration')
    expect(await submit(page)).toBe(409)

    await expect(page.locator('[data-testid="invitation-refusal"]')).toHaveAttribute('data-reason', 'no_seats_available')
    await expect.poll(() => seats.requests, { timeout: 10_000 }).toBeGreaterThan(before)
    await expect(page.locator('[data-testid="invitation-seats"]')).toHaveAttribute('data-full', 'true', { timeout: 10_000 })
  },
)

test(
  'the card counts an invitation that has been accepted but not joined yet',
  { tag: '@journey:invite-cloud-user' },
  async ({ page }) => {
    await stubInvitations(page, [
      linkInvitation({ invitationId: 'inv-e2e-1', status: 'active' }),
      linkInvitation({ invitationId: 'inv-e2e-2', status: 'bound' }),
      linkInvitation({ invitationId: 'inv-e2e-3', status: 'claimed' }),
      linkInvitation({ invitationId: 'inv-e2e-4', status: 'expired' }),
      linkInvitation({ invitationId: 'inv-e2e-5', status: 'revoked' }),
    ])

    await gotoUsers(page)

    // Bound is still outstanding: the invitation is live and revocable until its invitee joins
    await expect(page.locator('[data-testid="invitations-active-count"]'))
      .toHaveAttribute('data-count', '2', { timeout: 10_000 })
  },
)

test(
  'the card does not toast when the cloud cannot list the invitations',
  { tag: '@journey:invite-cloud-user' },
  async ({ page }) => {
    const stub = await stubInvitations(page)
    stub.listFailure = REFUSALS.cloud_unreachable

    // Read off the stub rather than timed from here: gotoUsers can wait on another worker's owner
    await gotoUsers(page)
    await expect.poll(() => stub.listed, { timeout: 10_000 }).toContain(503)

    await expect(page.locator('[data-testid="invitations-active-count"]')).toHaveAttribute('data-count', '0')
    await page.waitForTimeout(1_000)
    await expect(page.locator('.toaster .toast')).toHaveCount(0)
  },
)

test(
  'the drawer says the history could not be loaded in place of an empty list',
  { tag: '@journey:invite-cloud-user' },
  async ({ page }) => {
    const stub = await stubInvitations(page)
    stub.listFailure = REFUSALS.cloud_unreachable

    await gotoUsers(page)
    await openTab(page, 1)

    await expect(page.locator(`${LINK_TAB} [data-testid="invitations-load-error"]`))
      .toHaveAttribute('data-reason', 'cloud_unreachable', { timeout: 10_000 })
  },
)

// The owner mostly meets a refused credential here, on the list, rather than on a create
test(
  'a refused invitations credential on the list is told apart from an outage',
  { tag: '@journey:invite-cloud-user' },
  async ({ page }) => {
    const stub = await stubInvitations(page)
    stub.listFailure = REFUSALS.credential_refused

    await gotoUsers(page)
    await openTab(page, 1)

    await expect(page.locator(`${LINK_TAB} [data-testid="invitations-load-error"]`))
      .toHaveAttribute('data-reason', 'credential_refused', { timeout: 10_000 })
    await expect(page.locator('.toaster .toast')).toHaveCount(0)
  },
)

test(
  'an administrator sees the Manage button disabled, with a reason on it',
  { tag: ['@journey:invite-cloud-user', '@journey:access-control-gating'] },
  async ({ page }) => {
    await stubInvitations(page)

    await gotoUsers(page, { role: 'administrator' })

    const manage = page.locator('[data-testid="invitations-manage-button"]')

    await expect(manage).toBeDisabled({ timeout: 10_000 })
    await expect(manage).toHaveAttribute('title', /.+/)

    await manage.click({ force: true })
    await expect(page.locator('.manage-invitations')).toHaveCount(0)
  },
)
