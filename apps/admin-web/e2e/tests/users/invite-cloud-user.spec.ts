import type { Page, Route } from '@playwright/test'

import { test, expect, loginAsGuest } from '@cardinalapps/e2e-helpers'

/*
 * The invitations card on the Users page and the "Invite Using a Link" tab of the drawer behind it.
 *
 * The Media Server's invitation endpoints are a proxy in front of the cloud's invitation records,
 * and the e2e harness has no granted cloud account to mint one with, so the three routes the UI
 * touches are answered from an in-memory store here. The shapes are the ones the proxy passes
 * through: the list answers `[rows, count]`, a create answers the created row, a revoke answers
 * nothing.
 *
 * Nothing here asserts on user-facing copy — localization is coming — so the data attributes, the
 * request bodies and the structure are what these read.
 */

type StubInvitation = {
  invitationId: string,
  role: string,
  status: 'active' | 'bound' | 'claimed' | 'expired' | 'revoked',
  url: string,
  shortcode: string,
  expiresAt: string,
  createdAt: string,
}

const INVITATIONS_URL = '**/api/v1/invitations'
const INVITATION_URL = '**/api/v1/invitations/*'

const SHORTCODE = 'buaflq'

function invitation(overrides: Partial<StubInvitation> = {}): StubInvitation {
  const shortcode = overrides.shortcode ?? SHORTCODE

  return {
    invitationId: 'inv-e2e-1',
    role: 'administrator',
    status: 'active',
    shortcode,
    url: `https://join.cardinalapps.io/${shortcode.slice(0, 3)}-${shortcode.slice(3)}`,
    expiresAt: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString(),
    createdAt: new Date().toISOString(),
    ...overrides,
  }
}

function json(route: Route, status: number, body: unknown): Promise<void> {
  return route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
}

type Stub = {
  rows: StubInvitation[],
  creates: Record<string, unknown>[],
  revoked: string[],
}

/*
 * Registered newest-first by Playwright, so the single-id route has to go on last for a DELETE to
 * reach it rather than falling into the collection route.
 */
async function stubInvitations(page: Page, rows: StubInvitation[] = []): Promise<Stub> {
  const stub: Stub = { rows: [...rows], creates: [], revoked: [] }

  await page.route(INVITATIONS_URL, async (route) => {
    if (route.request().method() === 'POST') {
      const body = route.request().postDataJSON() as Record<string, unknown>

      stub.creates.push(body ?? {})

      const created = invitation({
        invitationId: `inv-e2e-${stub.rows.length + 1}`,
        role: body?.role as string,
        expiresAt: body?.expiresAt as string,
      })

      stub.rows.unshift(created)
      await json(route, 201, created)
      return
    }

    await json(route, 200, [stub.rows, stub.rows.length])
  })

  await page.route(INVITATION_URL, async (route) => {
    if (route.request().method() !== 'DELETE') {
      await route.fallback()
      return
    }

    const invitationId = new URL(route.request().url()).pathname.split('/').pop() ?? ''

    stub.revoked.push(invitationId)
    stub.rows = stub.rows.filter((row) => row.invitationId !== invitationId)

    await json(route, 200, true)
  })

  return stub
}

async function gotoUsers(page: Page): Promise<void> {
  await loginAsGuest(page)
  await page.click('a[href="/admin/users"]')
  await page.waitForURL((url) => url.pathname === '/admin/users', { timeout: 10_000 })
}

// The by-link tab is the second one; both tabs are in the DOM, only the active one is on screen.
async function openLinkTab(page: Page): Promise<void> {
  await page.click('[data-testid="invitations-manage-button"]')
  await page.waitForSelector('.manage-invitations', { timeout: 10_000 })
  await page.locator('.manage-invitations .drawer-tab-button').nth(1).click()
  await expect(page.locator('.manage-invitations .drawer-tabs')).toHaveAttribute('data-active', '1')
}

function row(page: Page, invitationId: string) {
  return page.locator(`.item-list[data-name="invitations"] li:has([data-invitation-id="${invitationId}"])`)
}

test(
  'generating an invitation posts the chosen role and puts the link on screen',
  { tag: '@journey:invite-cloud-user' },
  async ({ page }) => {
    const stub = await stubInvitations(page)

    await gotoUsers(page)
    await openLinkTab(page)

    /* The role Select's wrapper carries `data-name`, so options are picked by their `value`
       attribute (the role name, i18n-safe) rather than by their label. */
    await page.click('.create-invitation-link-form .custom-select[data-name="role"] .selected.upper')
    await page.click('.create-invitation-link-form .custom-select[data-name="role"] [value="administrator"]')

    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)

    await page.fill('#invitation-link-expiration', expiresAt.toISOString().slice(0, 16))

    const createRequest = page.waitForRequest(
      (req) => req.url().endsWith('/api/v1/invitations') && req.method() === 'POST',
      { timeout: 10_000 },
    )
    await page.click('[data-testid="invitation-create-submit"]')
    await createRequest

    expect(stub.creates).toHaveLength(1)
    expect(stub.creates[0].role).toBe('administrator')
    expect(typeof stub.creates[0].expiresAt).toBe('string')
    // The owner role is never on offer: the selector is filtered by the role's assignable flag
    expect(stub.creates[0].role).not.toBe('owner')

    const generated = page.locator('[data-testid="invitation-generated-link"]')

    await expect(generated).toBeVisible({ timeout: 10_000 })
    await expect(generated).toHaveValue(new RegExp(`${SHORTCODE.slice(0, 3)}-${SHORTCODE.slice(3)}$`))

    // The new invitation joins the history as an active row
    await expect(row(page, 'inv-e2e-1')).toBeVisible({ timeout: 10_000 })
    await expect(page.locator('[data-invitation-id="inv-e2e-1"]')).toHaveAttribute('data-status', 'active')
  },
)

test(
  'a refused create leaves the drawer open with the form intact',
  { tag: '@journey:invite-cloud-user' },
  async ({ page }) => {
    await stubInvitations(page)

    // Registered after the stub, so it intercepts first; only POSTs are refused
    await page.route(INVITATIONS_URL, async (route) => {
      if (route.request().method() !== 'POST') {
        await route.fallback()
        return
      }
      await json(route, 400, { message: 'The expiry is outside the permitted range.', statusCode: 400 })
    })

    await gotoUsers(page)
    await openLinkTab(page)

    await page.click('.create-invitation-link-form .custom-select[data-name="role"] .selected.upper')
    await page.click('.create-invitation-link-form .custom-select[data-name="role"] [value="administrator"]')

    const expiry = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 16)

    await page.fill('#invitation-link-expiration', expiry)

    const createResponse = page.waitForResponse(
      (res) => res.url().endsWith('/api/v1/invitations') && res.request().method() === 'POST',
      { timeout: 10_000 },
    )
    await page.click('[data-testid="invitation-create-submit"]')
    expect((await createResponse).status()).toBe(400)

    // The drawer stays open on the same tab, and the form keeps what was entered
    await expect(page.locator('.manage-invitations')).toBeVisible()
    await expect(page.locator('.manage-invitations .drawer-tabs')).toHaveAttribute('data-active', '1')
    await expect(
      page.locator('.create-invitation-link-form input[type="hidden"][name="role"]'),
    ).toHaveValue('administrator')
    await expect(page.locator('#invitation-link-expiration')).toHaveValue(expiry)
    await expect(page.locator('[data-testid="invitation-generated-link"]')).toHaveCount(0)
  },
)

test(
  'the owner role is not on offer in the role selector',
  { tag: '@journey:invite-cloud-user' },
  async ({ page }) => {
    await stubInvitations(page)

    await gotoUsers(page)
    await openLinkTab(page)

    const select = page.locator('.create-invitation-link-form .custom-select[data-name="role"]')

    await select.locator('.selected.upper').click()

    await expect(select.locator('.options')).toBeVisible({ timeout: 5_000 })
    await expect(select.locator('[value="owner"]')).toHaveCount(0)
  },
)

test(
  'revoking an invitation deletes it and takes it out of the list',
  { tag: '@journey:invite-cloud-user' },
  async ({ page }) => {
    const stub = await stubInvitations(page, [invitation({ invitationId: 'inv-e2e-9' })])

    await gotoUsers(page)
    await openLinkTab(page)

    await expect(row(page, 'inv-e2e-9')).toBeVisible({ timeout: 10_000 })

    await row(page, 'inv-e2e-9').locator('.item-list-item-controls .fa-trash-alt').click()

    const deleteRequest = page.waitForRequest(
      (req) => req.url().includes('/api/v1/invitations/inv-e2e-9') && req.method() === 'DELETE',
      { timeout: 10_000 },
    )
    await page.click('[data-testid="confirm-confirm"]')
    await deleteRequest

    expect(stub.revoked).toEqual(['inv-e2e-9'])
    await expect(row(page, 'inv-e2e-9')).toHaveCount(0, { timeout: 10_000 })
  },
)

test(
  'the card counts an invitation that has been accepted but not joined yet',
  { tag: '@journey:invite-cloud-user' },
  async ({ page }) => {
    await stubInvitations(page, [
      invitation({ invitationId: 'inv-e2e-1', status: 'active' }),
      invitation({ invitationId: 'inv-e2e-2', status: 'bound' }),
      invitation({ invitationId: 'inv-e2e-3', status: 'claimed' }),
      invitation({ invitationId: 'inv-e2e-4', status: 'expired' }),
      invitation({ invitationId: 'inv-e2e-5', status: 'revoked' }),
    ])

    await gotoUsers(page)

    // Bound is still outstanding — the invitation is live, revocable, and holding its seat
    await expect(page.locator('[data-testid="invitations-active-count"]'))
      .toHaveAttribute('data-count', '2', { timeout: 10_000 })
  },
)
