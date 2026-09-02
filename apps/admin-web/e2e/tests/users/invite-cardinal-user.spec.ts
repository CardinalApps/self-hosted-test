import type { Page, Route } from '@playwright/test'

import { test, expect, loginAsGuest, JWT_STORAGE_KEY } from '@cardinalapps/e2e-helpers'

/*
 * The "Invite a Cardinal User" tab of the invitations drawer on the Users page.
 *
 * Two servers stand behind this tab and both are stubbed. The search runs against Cardinal Cloud on
 * the admin's own cloud account, which the e2e harness has no way to hold, so a cloud session is
 * seeded into localStorage and the search endpoint is answered here. The create goes to the Media
 * Server's invitation proxy, which is answered here too, the same way the by-link spec does it.
 *
 * Nothing here asserts on user-facing copy — localization is coming — so the data attributes, the
 * request bodies and the structure are what these read.
 */

const INVITATIONS_URL = '**/api/v1/invitations'
const PUBLIC_PROFILES_URL = '**/public-profiles?*'

const TARGET = { publicUserId: 'kcmrvfeahwtz', publicName: 'Ada Lovelace' }

// A structurally real JWT: middleware on the Media Server decodes the header it is sent
const CLOUD_JWT = [
  btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' })),
  btoa(JSON.stringify({ sub: 'cloud-user-e2e', exp: Math.floor(Date.now() / 1000) + 86_400 })),
  'e2e-signature',
].join('.').replace(/=/g, '')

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

type Invitations = { creates: Record<string, unknown>[], rows: Record<string, unknown>[] }

async function stubInvitations(
  page: Page,
  { createStatus = 201, createBody = null, rows = [] }: {
    createStatus?: number,
    createBody?: unknown,
    rows?: Record<string, unknown>[],
  } = {},
): Promise<Invitations> {
  const stub: Invitations = { creates: [], rows: [...rows] }

  await page.route(INVITATIONS_URL, async (route) => {
    if (route.request().method() === 'POST') {
      const body = route.request().postDataJSON() as Record<string, unknown>

      stub.creates.push(body ?? {})

      if (createStatus !== 201) {
        await json(route, createStatus, createBody)
        return
      }

      /* What the cloud answers for a direct invitation: no shortcode and no url, because the
         invitation reaches its target by email and nowhere else. */
      const created = {
        invitationId: `inv-direct-${stub.rows.length + 1}`,
        role: body?.role as string,
        status: 'active',
        targetPublicUserId: body?.targetPublicUserId as string,
        expiresAt: body?.expiresAt as string,
        createdAt: new Date().toISOString(),
      }

      stub.rows.unshift(created)
      await json(route, 201, created)
      return
    }

    await json(route, 200, [stub.rows, stub.rows.length])
  })

  return stub
}

// Seeded before any script runs, so the app never sees a window without the cloud session
async function seedCloudSession(page: Page): Promise<void> {
  await page.addInitScript(
    ([key, jwt]) => window.localStorage.setItem(key, jwt),
    [JWT_STORAGE_KEY, CLOUD_JWT] as const,
  )
}

async function gotoUsers(page: Page): Promise<void> {
  await loginAsGuest(page)
  await page.click('a[href="/admin/users"]')
  await page.waitForURL((url) => url.pathname === '/admin/users', { timeout: 10_000 })
}

// The by-Cardinal-user tab is the first one
async function openUserTab(page: Page): Promise<void> {
  await page.click('[data-testid="invitations-manage-button"]')
  await page.waitForSelector('.manage-invitations', { timeout: 10_000 })
  await expect(page.locator('.manage-invitations .drawer-tabs')).toHaveAttribute('data-active', '0')
}

async function chooseTarget(page: Page): Promise<void> {
  await page.fill('.manage-invitations .invite-user-search input[type="search"]', 'Ada')
  await page.click(`[data-testid="public-profile-result"][data-public-user-id="${TARGET.publicUserId}"]`)
  await expect(page.locator('[data-testid="invite-user-selected"]')).toBeVisible({ timeout: 5_000 })
}

async function fillTheForm(page: Page): Promise<string> {
  await page.click('.invite-user-form .custom-select[data-name="role"] .selected.upper')
  await page.click('.invite-user-form .custom-select[data-name="role"] [value="administrator"]')

  const expiry = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 16)

  await page.fill('#invitation-user-expiration', expiry)

  return expiry
}

test(
  'inviting a Cardinal user by name sends the target to the server and offers no link to share',
  { tag: '@journey:invite-cloud-user' },
  async ({ page }) => {
    await seedCloudSession(page)
    const invitations = await stubInvitations(page)
    const search = await stubSearch(page, { status: 200, body: [TARGET] })

    await gotoUsers(page)
    await openUserTab(page)
    await chooseTarget(page)

    // The instance reports itself so the cloud can record where the search came from
    expect(search.queries).toHaveLength(1)
    expect(search.queries[0].get('name')).toBe('Ada')
    expect(search.queries[0].get('instanceId')).toBeTruthy()

    await fillTheForm(page)

    const createRequest = page.waitForRequest(
      (req) => req.url().endsWith('/api/v1/invitations') && req.method() === 'POST',
      { timeout: 10_000 },
    )
    await page.click('[data-testid="invite-user-submit"]')
    await createRequest

    expect(invitations.creates).toHaveLength(1)
    expect(invitations.creates[0].targetPublicUserId).toBe(TARGET.publicUserId)
    expect(invitations.creates[0].role).toBe('administrator')
    expect(typeof invitations.creates[0].expiresAt).toBe('string')

    /* A direct invitation is emailed and has no code: the tab must never put a link or a code on
       screen, and the by-link tab's link field is the only thing that ever would. */
    await expect(page.locator('[data-testid="invite-user-sent"]')).toBeVisible({ timeout: 10_000 })
    await expect(page.locator('[data-testid="invitation-generated-link"]')).toHaveCount(0)

    // The new invitation joins this tab's history, addressed by its target
    await expect(
      page.locator(`[data-testid="invitation-row"][data-public-user-id="${TARGET.publicUserId}"]`),
    ).toBeVisible({ timeout: 10_000 })
  },
)

test(
  'a refused create leaves the drawer open with the chosen account intact',
  { tag: '@journey:invite-cloud-user' },
  async ({ page }) => {
    await seedCloudSession(page)
    await stubInvitations(page, {
      createStatus: 409,
      createBody: { statusCode: 409, message: 'That account already has a live invitation.', code: 'duplicate_target' },
    })
    await stubSearch(page, { status: 200, body: [TARGET] })

    await gotoUsers(page)
    await openUserTab(page)
    await chooseTarget(page)

    const expiry = await fillTheForm(page)

    const createResponse = page.waitForResponse(
      (res) => res.url().endsWith('/api/v1/invitations') && res.request().method() === 'POST',
      { timeout: 10_000 },
    )
    await page.click('[data-testid="invite-user-submit"]')
    expect((await createResponse).status()).toBe(409)

    await expect(page.locator('.manage-invitations')).toBeVisible()
    await expect(page.locator('.manage-invitations .drawer-tabs')).toHaveAttribute('data-active', '0')
    await expect(page.locator('[data-testid="invite-user-selected"]'))
      .toHaveAttribute('data-public-user-id', TARGET.publicUserId)
    await expect(page.locator('.invite-user-form input[type="hidden"][name="role"]')).toHaveValue('administrator')
    await expect(page.locator('#invitation-user-expiration')).toHaveValue(expiry)
    await expect(page.locator('[data-testid="invite-user-sent"]')).toHaveCount(0)
  },
)

test(
  'a rate-limited search says so in place of the results rather than toasting',
  { tag: '@journey:invite-cloud-user' },
  async ({ page }) => {
    await seedCloudSession(page)
    await stubInvitations(page)
    await stubSearch(page, { status: 429, body: { code: 'search_limit' } })

    await gotoUsers(page)
    await openUserTab(page)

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
    await openUserTab(page)

    await expect(page.locator('[data-testid="invite-user-search-notice"]'))
      .toHaveAttribute('data-state', 'signed_out', { timeout: 10_000 })

    // A box that cannot search is not offered at all, so there is no request loop to fall into
    await expect(page.locator('.manage-invitations .invite-user-search input[type="search"]')).toHaveCount(0)

    await page.waitForTimeout(1_000)
    expect(search.queries).toHaveLength(0)
  },
)
