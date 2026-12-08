import { randomUUID } from 'node:crypto'
import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import type { Page, Route } from '@playwright/test'

import { expect, deleteLocalUser, seedLocalUser, JWT_STORAGE_KEY } from '@cardinalapps/e2e-helpers'
import { SUBSCRIPTIONS } from '@cardinalapps/products/dist/cjs/subscriptions'

/*
 * Stubs for the routes the invitations drawer touches, shaped like the real ones.
 *
 * The Media Server's invitation endpoints are a proxy in front of the cloud's invitation records,
 * and the e2e harness has no granted cloud account to mint one with, so they are answered from an
 * in-memory store. The list answers `[rows, count]`; a create answers the created row with a 201;
 * a revoke answers `true` and the cloud keeps the row, now `revoked` — nothing is ever deleted.
 */

export type InvitationStatus = 'active' | 'bound' | 'claimed' | 'expired' | 'revoked'

export type StubInvitation = {
  invitationId: string,
  role: string,
  status: InvitationStatus,
  url?: string,
  shortcode?: string,
  targetPublicUserId?: string | null,
  expiresAt: string,
  createdAt: string,
  revokedAt?: string | null,
}

export type Refusal = { status: number, body: unknown }

/* The refusals the Media Server passes back from a create, each with what the drawer files it
   under (`data-reason` on the refusal alert). */
export const REFUSALS: Record<string, Refusal> = {
  no_seats_available: {
    status: 409,
    body: { statusCode: 409, message: 'No seat is free on this server.', code: 'no_seats_available' },
  },
  daily_invitation_limit: {
    status: 409,
    body: {
      statusCode: 409,
      message: 'This account has created as many invitations as it can today. Try again tomorrow.',
      code: 'daily_invitation_limit',
    },
  },
  // The cloud says nothing beyond the code, so as not to reveal whether the account exists
  target_unavailable: {
    status: 404,
    body: { statusCode: 404, code: 'target_unavailable' },
  },
  cloud_unreachable: {
    status: 503,
    body: { statusCode: 503, message: 'The Cardinal cloud could not be reached.', error: 'Service Unavailable' },
  },
  credential_refused: {
    status: 400,
    body: {
      statusCode: 400,
      message: 'This server\'s invitations credential was refused. Create an invitation while signed in with your Cardinal account to restore it.',
      code: 'invitations_credential_refused',
    },
  },
  // A create made while signed in to Cardinal as someone other than this server's owner
  wrong_account: {
    status: 403,
    body: { statusCode: 403, message: 'Only the owner of this server can set up invitations, and it only has to be done once.' },
  },
}

export const INVITATIONS_URL = '**/api/v1/invitations'
const INVITATION_URL = '**/api/v1/invitations/*'
const SEATS_URL = '**/api/v1/licensing/seats'
const SUBSCRIPTION_URL = '**/api/v1/licensing/subscription'

export const SHORTCODE = 'buaflq'

// The real default share link: the account app's join page, which sends the visitor on to the server
export const joinUrl = (shortcode: string): string => `https://account.cardinalapps.cloud/join/${shortcode}`

export function linkInvitation(overrides: Partial<StubInvitation> = {}): StubInvitation {
  const shortcode = overrides.shortcode ?? SHORTCODE

  return {
    invitationId: 'inv-e2e-1',
    role: 'administrator',
    status: 'active',
    shortcode,
    url: joinUrl(shortcode),
    expiresAt: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString(),
    createdAt: new Date().toISOString(),
    ...overrides,
  }
}

// What the cloud answers for a direct invitation: no shortcode and no url, since it reaches its target by email
export function directInvitation(targetPublicUserId: string, overrides: Partial<StubInvitation> = {}): StubInvitation {
  return {
    invitationId: 'inv-direct-1',
    role: 'media_apps_user',
    status: 'active',
    targetPublicUserId,
    expiresAt: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString(),
    createdAt: new Date().toISOString(),
    ...overrides,
  }
}

function json(route: Route, status: number, body: unknown): Promise<void> {
  return route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
}

export type InvitationsStub = {
  rows: StubInvitation[],
  creates: Record<string, unknown>[],
  revoked: string[],
  // Set to refuse the next creates with this answer; null lets them through
  refuseWith: Refusal | null,
  // Set to fail the list itself
  listFailure: Refusal | null,
  // The status each list request was answered with, in order
  listed: number[],
}

/*
 * Registered newest-first by Playwright, so the single-id route goes on last for a DELETE to reach
 * it rather than falling into the collection route.
 */
export async function stubInvitations(page: Page, rows: StubInvitation[] = []): Promise<InvitationsStub> {
  const stub: InvitationsStub = { rows: [...rows], creates: [], revoked: [], refuseWith: null, listFailure: null, listed: [] }

  await page.route(INVITATIONS_URL, async (route) => {
    if (route.request().method() === 'POST') {
      const body = (route.request().postDataJSON() ?? {}) as Record<string, unknown>

      stub.creates.push(body)

      if (stub.refuseWith) {
        await json(route, stub.refuseWith.status, stub.refuseWith.body)
        return
      }

      const id = stub.rows.length + 1
      const target = body.targetPublicUserId as string | undefined

      /* The cloud revokes the target's outstanding direct invitations before it creates the new
         one, so a re-invite leaves the earlier row behind as revoked. */
      if (target) {
        stub.rows = stub.rows.map((row) => row.targetPublicUserId === target && ['active', 'bound'].includes(row.status)
          ? { ...row, status: 'revoked', revokedAt: new Date().toISOString() }
          : row)
      }

      const created = target
        ? directInvitation(target, {
          invitationId: `inv-direct-${id}`,
          role: body.role as string,
          expiresAt: body.expiresAt as string,
        })
        : linkInvitation({
          invitationId: `inv-e2e-${id}`,
          role: body.role as string,
          expiresAt: body.expiresAt as string,
        })

      stub.rows.unshift(created)
      await json(route, 201, created)
      return
    }

    if (stub.listFailure) {
      stub.listed.push(stub.listFailure.status)
      await json(route, stub.listFailure.status, stub.listFailure.body)
      return
    }

    stub.listed.push(200)
    await json(route, 200, [stub.rows, stub.rows.length])
  })

  await page.route(INVITATION_URL, async (route) => {
    if (route.request().method() !== 'DELETE') {
      await route.fallback()
      return
    }

    const invitationId = new URL(route.request().url()).pathname.split('/').pop() ?? ''

    stub.revoked.push(invitationId)
    stub.rows = stub.rows.map((row) => row.invitationId === invitationId
      ? { ...row, status: 'revoked', revokedAt: new Date().toISOString() }
      : row)

    await json(route, 200, true)
  })

  return stub
}

export type Seats = { total: number, used: number }

// `seats` is read on every request, so a test can change what the server reports between reads
export type SeatsStub = { seats: Seats, requests: number }

const seatsStubs = new WeakMap<Page, SeatsStub>()

/*
 * The seeded owner is a local account with no Cardinal plan cached, which the Media Server cannot
 * price, so both licensing reads are answered here: the seat count, and the plan behind it with
 * its seats made to match.
 */
export async function stubSeats(page: Page, seats: Seats = { total: 6, used: 1 }): Promise<SeatsStub> {
  const existing = seatsStubs.get(page)

  if (existing) {
    existing.seats = seats
    return existing
  }

  const stub: SeatsStub = { seats, requests: 0 }
  seatsStubs.set(page, stub)

  await page.route(SEATS_URL, async (route) => {
    stub.requests += 1
    await json(route, 200, stub.seats)
  })

  await page.route(SUBSCRIPTION_URL, async (route) => {
    const plan = SUBSCRIPTIONS.pro
    await json(route, 200, { ...plan, provides: { ...plan.provides, seats: stub.seats.total } })
  })

  return stub
}

// A structurally real JWT: middleware on the Media Server decodes the header it is sent
const CLOUD_JWT = [
  btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' })),
  btoa(JSON.stringify({ sub: 'cloud-user-e2e', exp: Math.floor(Date.now() / 1000) + 86_400 })),
  'e2e-signature',
].join('.').replace(/=/g, '')

/*
 * Plants the Cardinal session once the local sign-in is done, the order a real owner ends up holding
 * both in. Planted any earlier, it is wiped with every other token by the signed-out app's first
 * refusal. Navigation after this has to stay in the SPA: nothing re-plants it on a reload.
 */
async function seedCloudSession(page: Page): Promise<void> {
  await page.evaluate(
    ([key, jwt]) => window.localStorage.setItem(key, jwt),
    [JWT_STORAGE_KEY, CLOUD_JWT] as const,
  )
}

const seededUserIds: string[] = []

// Every spec using `gotoUsers` registers this as its afterEach, so seeded accounts do not pile up on a shared dev server
export async function deleteSeededUsers(): Promise<void> {
  for (const userId of seededUserIds.splice(0)) {
    await deleteLocalUser(userId).catch(() => {})
  }

  releaseOwnerLock()
}

/*
 * A server has one owner, and the dev endpoint's check for an existing one is not atomic: two
 * workers seeding at once both get through and leave the server with two owners. So whichever
 * worker seeds the owner holds this lock, across processes, until its afterEach has deleted it.
 * A lock older than any test can run is taken to be left over from a run that was killed.
 */
const OWNER_LOCK = path.join(os.tmpdir(), 'cardinal-admin-web-e2e-seeded-owner.lock')
const OWNER_LOCK_STALE_MS = 5 * 60_000
const OWNER_LOCK_WAIT_MS = 90_000

let holdsOwnerLock = false

async function acquireOwnerLock(): Promise<void> {
  const deadline = Date.now() + OWNER_LOCK_WAIT_MS

  for (;;) {
    try {
      fs.closeSync(fs.openSync(OWNER_LOCK, 'wx'))
      holdsOwnerLock = true
      return
    } catch (error) {
      if ((error as { code?: string }).code !== 'EEXIST') throw error
    }

    try {
      if (Date.now() - fs.statSync(OWNER_LOCK).mtimeMs > OWNER_LOCK_STALE_MS) {
        fs.rmSync(OWNER_LOCK, { force: true })
        continue
      }
    } catch {
      continue
    }

    if (Date.now() > deadline) {
      throw new Error(`Another worker held the seeded owner for over ${OWNER_LOCK_WAIT_MS / 1000}s (${OWNER_LOCK})`)
    }

    await new Promise((resolve) => setTimeout(resolve, 250))
  }
}

function releaseOwnerLock(): void {
  if (holdsOwnerLock) {
    fs.rmSync(OWNER_LOCK, { force: true })
    holdsOwnerLock = false
  }
}

/*
 * Signs in as a fresh local account holding `role`. Managing invitations is owner-only, and the
 * Guest account is an administrator, so the drawer's specs sign in as a seeded owner. The dev
 * endpoint refuses a second owner, so these specs need a server nobody has claimed.
 */
async function loginAsSeededUser(page: Page, role: 'owner' | 'administrator'): Promise<void> {
  const username = `e2e-${role}-${randomUUID().slice(0, 8)}`
  const password = 'TestPass123!'
  if (role === 'owner') {
    await acquireOwnerLock()
  }

  const { userId } = await seedLocalUser({ username, password, role })

  seededUserIds.push(userId)

  await page.goto('/admin/login')
  await page.waitForSelector('.app-loading', { state: 'hidden', timeout: 10_000 })
  await page.click('[data-testid="login-with-local-account-button"]')
  await page.fill('[data-testid="login-local-username"]', username)
  await page.fill('[data-testid="login-local-password"]', password)
  await page.click('[data-testid="login-local-submit"]')
  await page.waitForURL((url) => url.pathname.startsWith('/admin') && url.pathname !== '/admin/login', { timeout: 10_000 })
}

// SPA navigation only: a full reload drops the session the login just made
export async function gotoUsers(
  page: Page,
  { role = 'owner', cloudSession = false }: { role?: 'owner' | 'administrator', cloudSession?: boolean } = {},
): Promise<void> {
  if (!seatsStubs.has(page)) {
    await stubSeats(page)
  }

  await loginAsSeededUser(page, role)

  if (cloudSession) {
    await seedCloudSession(page)
  }

  await page.click('a[href="/admin/users"]')
  await page.waitForURL((url) => url.pathname === '/admin/users', { timeout: 10_000 })
}

// Both tabs are in the DOM; only the active one is on screen
export async function openTab(page: Page, index: 0 | 1): Promise<void> {
  await page.click('[data-testid="invitations-manage-button"]')
  await page.waitForSelector('.manage-invitations', { timeout: 10_000 })

  if (index === 1) {
    await page.locator('.manage-invitations .drawer-tab-button').nth(1).click()
  }

  await expect(page.locator('.manage-invitations .drawer-tabs')).toHaveAttribute('data-active', String(index))
}

/* The role Select's wrapper carries `data-name`, so options are picked by their `value` attribute
   (the role name, i18n-safe) rather than by their label. */
export async function chooseRole(page: Page, scope: string, role: string): Promise<void> {
  await page.click(`${scope} .custom-select[data-name="role"] .selected.upper`)
  await page.click(`${scope} .custom-select[data-name="role"] [value="${role}"]`)
}

export async function fillExpiry(page: Page, inputId: string): Promise<string> {
  const expiry = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 16)

  await page.fill(`#${inputId}`, expiry)

  return expiry
}
