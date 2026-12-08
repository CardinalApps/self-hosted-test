import type { Page, Route } from '@playwright/test'

import { test, expect } from '@cardinalapps/e2e-helpers'

import {
  REFUSALS,
  chooseRole,
  deleteSeededUsers,
  directInvitation,
  fillExpiry,
  gotoUsers,
  openTab,
  stubInvitations,
} from './invitationStubs'

/*
 * The "Invite a Cardinal User" tab of the invitations drawer on the Users page.
 *
 * Managing invitations is owner-only, so these sign in as a seeded owner (see gotoUsers).
 *
 * Two servers stand behind this tab and both are stubbed. The search runs against Cardinal Cloud on
 * the admin's own cloud account, which the e2e harness has no way to hold, so a cloud session is
 * seeded into localStorage and the search endpoint is answered here. The create goes to the Media
 * Server's invitation proxy, which is answered from the shared invitation stub.
 *
 * Nothing here asserts on user-facing copy — localization is coming — so the data attributes, the
 * request bodies and the structure are what these read.
 */

test.afterEach(deleteSeededUsers)

const PUBLIC_PROFILES_URL = '**/public-profiles?*'

const TARGET = { publicUserId: 'kcmrvfeahwtz', publicName: 'Ada Lovelace' }

const USER_TAB = '.manage-invitations .drawer-tab[data-index="0"]'
const FORM = '.invite-user-form'

function json(route: Route, status: number, body: unknown): Promise<void> {
  return route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
}

type Search = { queries: URLSearchParams[] }

async function stubSearch(page: Page, reply: { status: number, body: unknown }): Promise<Search> {
  const search: Search = { queries: [] }

  await page.route(PUBLIC_PROFILES_URL, async (route) => {
    search.queries.push(new URL(route.request().url()).searchParams)
    await json(route, reply.status, reply.body)
  })

  return search
}

async function chooseTarget(page: Page): Promise<void> {
  await page.fill('.manage-invitations .invite-user-search input[type="search"]', 'Ada')
  await page.click(`[data-testid="public-profile-result"][data-public-user-id="${TARGET.publicUserId}"]`)
  await expect(page.locator('[data-testid="invite-user-selected"]')).toBeVisible({ timeout: 5_000 })
}

async function send(page: Page): Promise<number> {
  const createResponse = page.waitForResponse(
    (res) => res.url().endsWith('/api/v1/invitations') && res.request().method() === 'POST',
    { timeout: 10_000 },
  )
  await page.click('[data-testid="invite-user-submit"]')

  return (await createResponse).status()
}

function liveRow(page: Page, invitationId: string) {
  return page.locator(`.item-list[data-name="user-invitations"] li:has([data-invitation-id="${invitationId}"])`)
}

function pastRow(page: Page, invitationId: string) {
  return page.locator(`.item-list[data-name="user-invitations-past"] li:has([data-invitation-id="${invitationId}"])`)
}

test(
  'inviting a Cardinal user by name sends the target to the server and offers no link to share',
  { tag: '@journey:invite-cloud-user' },
  async ({ page }) => {
    const invitations = await stubInvitations(page)
    const search = await stubSearch(page, { status: 200, body: [TARGET] })

    await gotoUsers(page, { cloudSession: true })
    await openTab(page, 0)
    await chooseTarget(page)

    // The instance reports itself so the cloud can record where the search came from
    expect(search.queries).toHaveLength(1)
    expect(search.queries[0].get('name')).toBe('Ada')
    expect(search.queries[0].get('instanceId')).toBeTruthy()

    await chooseRole(page, FORM, 'administrator')
    await fillExpiry(page, 'invitation-user-expiration')

    expect(await send(page)).toBe(201)

    expect(invitations.creates).toHaveLength(1)
    expect(invitations.creates[0].targetPublicUserId).toBe(TARGET.publicUserId)
    expect(invitations.creates[0].role).toBe('administrator')
    expect(typeof invitations.creates[0].expiresAt).toBe('string')

    /* A direct invitation is emailed and has no code: the tab must never put a link or a code on
       screen, and the by-link tab's link field is the only thing that ever would. */
    const sent = page.locator('[data-testid="invite-user-sent"]')

    await expect(sent).toBeVisible({ timeout: 10_000 })
    await expect(sent).toHaveAttribute('data-replaced', 'false')
    await expect(page.locator('[data-testid="invitation-generated-link"]')).toHaveCount(0)

    /* The emailed code is only half of what the invitee needs: they sign in to this server, so the
       owner is handed its address to pass on. */
    const address = sent.locator('[data-testid="invitation-server-address"]')

    await expect(address).toBeVisible()
    await expect(address.locator('.list-control-copy')).toHaveCount(1)

    await expect(
      page.locator(`[data-testid="invitation-row"][data-public-user-id="${TARGET.publicUserId}"]`),
    ).toBeVisible({ timeout: 10_000 })
  },
)

test(
  'the role starts on one that can sign in to Cinema',
  { tag: '@journey:invite-cloud-user' },
  async ({ page }) => {
    const invitations = await stubInvitations(page)
    await stubSearch(page, { status: 200, body: [TARGET] })

    await gotoUsers(page, { cloudSession: true })
    await openTab(page, 0)
    await chooseTarget(page)

    await expect(page.locator(`${FORM} [data-testid="invitation-role-hint"]`)).toHaveAttribute('data-sign-ins', /CinemaApp\.Login/)
    await expect(page.locator(`${FORM} [data-testid="invitation-role-no-cinema"]`)).toHaveCount(0)

    // Sent without touching the role, the default is what goes
    await fillExpiry(page, 'invitation-user-expiration')
    expect(await send(page)).toBe(201)

    expect(typeof invitations.creates[0].role).toBe('string')
    expect(invitations.creates[0].role).not.toBe('')
  },
)

test(
  'a refused create leaves the chosen account intact and says why without toasting',
  { tag: '@journey:invite-cloud-user' },
  async ({ page }) => {
    const invitations = await stubInvitations(page)
    invitations.refuseWith = REFUSALS.target_unavailable
    await stubSearch(page, { status: 200, body: [TARGET] })

    await gotoUsers(page, { cloudSession: true })
    await openTab(page, 0)
    await chooseTarget(page)

    await chooseRole(page, FORM, 'administrator')
    const expiry = await fillExpiry(page, 'invitation-user-expiration')

    expect(await send(page)).toBe(404)

    await expect(page.locator('[data-testid="invitation-refusal"]')).toHaveAttribute('data-reason', 'target_unavailable')
    await expect(page.locator('.toaster .toast')).toHaveCount(0)

    await expect(page.locator('.manage-invitations .drawer-tabs')).toHaveAttribute('data-active', '0')
    await expect(page.locator('[data-testid="invite-user-selected"]'))
      .toHaveAttribute('data-public-user-id', TARGET.publicUserId)
    await expect(page.locator(`${FORM} input[type="hidden"][name="role"]`)).toHaveValue('administrator')
    await expect(page.locator('#invitation-user-expiration')).toHaveValue(expiry)
    await expect(page.locator('[data-testid="invite-user-sent"]')).toHaveCount(0)

    // Each of the other refusals gets its own reason too
    for (const reason of ['no_seats_available', 'daily_invitation_limit', 'cloud_unreachable', 'credential_refused', 'wrong_account']) {
      invitations.refuseWith = REFUSALS[reason]

      expect(await send(page)).toBe(REFUSALS[reason].status)
      await expect(page.locator('[data-testid="invitation-refusal"]')).toHaveAttribute('data-reason', reason)
    }

    await expect(page.locator('.toaster .toast')).toHaveCount(0)
  },
)

test(
  're-inviting an account says the earlier invitation is replaced, and the earlier row ends up revoked',
  { tag: '@journey:invite-cloud-user' },
  async ({ page }) => {
    await stubInvitations(page, [directInvitation(TARGET.publicUserId, { invitationId: 'inv-direct-earlier' })])
    await stubSearch(page, { status: 200, body: [TARGET] })

    await gotoUsers(page, { cloudSession: true })
    await openTab(page, 0)

    await expect(liveRow(page, 'inv-direct-earlier')).toBeVisible({ timeout: 10_000 })

    await chooseTarget(page)

    await expect(page.locator('[data-testid="invite-user-replaces"]')).toHaveCount(1)

    await fillExpiry(page, 'invitation-user-expiration')
    expect(await send(page)).toBe(201)

    await expect(page.locator('[data-testid="invite-user-sent"]')).toHaveAttribute('data-replaced', 'true', { timeout: 10_000 })

    await expect(liveRow(page, 'inv-direct-earlier')).toHaveCount(0, { timeout: 10_000 })
    await page.locator(`${USER_TAB} [data-testid="invitations-past-toggle"]`).click()
    await expect(pastRow(page, 'inv-direct-earlier').locator('[data-invitation-id="inv-direct-earlier"]'))
      .toHaveAttribute('data-status', 'revoked')
  },
)

test(
  'a bound invitation still shows when it expires and can still be revoked',
  { tag: '@journey:invite-cloud-user' },
  async ({ page }) => {
    await stubInvitations(page, [
      directInvitation('aaaabbbbcccc', { invitationId: 'inv-direct-bound', status: 'bound' }),
      directInvitation('ddddeeeeffff', { invitationId: 'inv-direct-claimed', status: 'claimed' }),
    ])

    await gotoUsers(page, { cloudSession: true })
    await openTab(page, 0)

    const bound = liveRow(page, 'inv-direct-bound')

    await expect(bound).toBeVisible({ timeout: 10_000 })
    await expect(bound.locator('.invitation-expiry')).toHaveCount(1)
    await expect(bound.locator('.list-control-revoke')).toHaveCount(1)
    // A direct invitation has no link, so there is never anything to copy
    await expect(bound.locator('.list-control-copy')).toHaveCount(0)

    await page.locator(`${USER_TAB} [data-testid="invitations-past-toggle"]`).click()

    const claimed = pastRow(page, 'inv-direct-claimed')

    await expect(claimed).toBeVisible()
    await expect(claimed.locator('.invitation-expiry')).toHaveCount(0)
    await expect(claimed.locator('.item-list-item-controls')).toHaveCount(0)
  },
)

test(
  'a rate-limited search says so in place of the results rather than toasting',
  { tag: '@journey:invite-cloud-user' },
  async ({ page }) => {
    await stubInvitations(page)
    await stubSearch(page, { status: 429, body: { code: 'search_limit' } })

    await gotoUsers(page, { cloudSession: true })
    await openTab(page, 0)

    await page.fill('.manage-invitations .invite-user-search input[type="search"]', 'Ada')

    await expect(page.locator('[data-testid="invite-user-search-notice"]'))
      .toHaveAttribute('data-state', 'search_limit', { timeout: 10_000 })
    await expect(page.locator('[data-testid="public-profile-results"]')).toHaveCount(0)
    await expect(page.locator('.toaster .toast')).toHaveCount(0)
  },
)

test(
  'an admin with no Cardinal session is told to sign in rather than left searching',
  { tag: '@journey:invite-cloud-user' },
  async ({ page }) => {
    await stubInvitations(page)
    const search = await stubSearch(page, { status: 200, body: [TARGET] })

    await gotoUsers(page)
    await openTab(page, 0)

    await expect(page.locator('[data-testid="invite-user-search-notice"]'))
      .toHaveAttribute('data-state', 'signed_out', { timeout: 10_000 })

    // A box that cannot search is not offered at all, so there is no request loop to fall into
    await expect(page.locator('.manage-invitations .invite-user-search input[type="search"]')).toHaveCount(0)

    await page.waitForTimeout(1_000)
    expect(search.queries).toHaveLength(0)
  },
)
