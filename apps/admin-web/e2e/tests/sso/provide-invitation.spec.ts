import { v4 as uuid } from 'uuid'
import type { Page } from '@playwright/test'

import {
  test,
  expect,
  registerUser,
  deleteTestUser,
  confirmUserEmail,
  getUserIdFromJwt,
  createSelfHostedClaim,
  deleteSelfHostedClaim,
  mockMediaServerInstance,
  JWT_STORAGE_KEY,
  LOGIN_BUTTON_SELECTOR,
} from '@cardinalapps/e2e-helpers'

/*
  Somebody who is not the owner of a claimed self-hosted instance has to present an invitation
  code before they can finish signing in. The challenge sits between EMAIL_AND_PASSWORD and
  AUTHORIZE_UNTRUSTED_APP, and is the only place an invitation is ever bound.

  The owner and the instance claim are seeded through the auth server's dev endpoints, so the
  spec owns both identities and never contends with the live server's own state.
*/

// Use explicit IPv4 — Node resolves 'localhost' to ::1, which the auth server does not bind.
const AUTH_BASE = 'http://127.0.0.1:4013'

// Keep in sync with the UA the e2e helpers send; the auth server fingerprints it per session.
const BROWSER_UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'

const PROVIDE_INVITATION_VIEW = '[data-testid="sso-provide-invitation"]'
const INVITATION_CODE_INPUT = '[data-testid="sso-invitation-code-input"]'
const INVITATION_SUBMIT = '[data-testid="sso-invitation-submit"]'
const CREDENTIALS_SUBMIT = 'form.loginForm button[type="submit"]'
const CONSENT_VIEW = '.reviewAndConsent'

// Creates one invitation for an instance through the auth server's dev seeder.
async function seedInvitation(instanceId: string): Promise<{ shortcode: string, url: string }> {
  const res = await fetch(`${AUTH_BASE}/dev/invitations`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'User-Agent': BROWSER_UA,
    },
    body: JSON.stringify({ instanceId, role: 'newcomer' }),
  })

  if (!res.ok) {
    throw new Error(`seedInvitation failed (${res.status}): ${await res.text()}`)
  }

  return res.json()
}

// Signs the visitor in as far as the first challenge after the credentials step.
async function signInAsVisitor(page: Page, email: string, password: string): Promise<Page> {
  await page.goto('/admin/login')
  await page.waitForSelector(LOGIN_BUTTON_SELECTOR, { timeout: 10_000 })

  const popupPromise = page.waitForEvent('popup')
  await page.click(LOGIN_BUTTON_SELECTOR)
  const popup = await popupPromise

  await popup.waitForSelector('#login-email', { timeout: 10_000 })
  await popup.fill('#login-email', email)
  await popup.fill('#login-pw', password)
  await popup.locator(CREDENTIALS_SUBMIT).click()

  return popup
}

test(
  'a non-owner pastes an invitation code and reaches the authorization step',
  { tag: '@journey:invite-cloud-user' },
  async ({ page, testEmail, testPassword }) => {
    const instanceId = uuid()
    await mockMediaServerInstance(page, { instanceId, serverName: 'e2e-invitation' })

    const ownerEmail = `e2e-owner-${uuid()}@test.invalid`
    const ownerJwt = await registerUser(ownerEmail, testPassword)
    await confirmUserEmail(getUserIdFromJwt(ownerJwt))
    await createSelfHostedClaim(instanceId, getUserIdFromJwt(ownerJwt))

    const visitorJwt = await registerUser(testEmail, testPassword)
    await confirmUserEmail(getUserIdFromJwt(visitorJwt))

    const invitation = await seedInvitation(instanceId)

    try {
      const popup = await signInAsVisitor(page, testEmail, testPassword)

      await expect(popup.locator(PROVIDE_INVITATION_VIEW)).toBeVisible({ timeout: 10_000 })

      // The hyphen is display-only; the server strips it before looking the code up.
      const displayCode = `${invitation.shortcode.slice(0, 3)}-${invitation.shortcode.slice(3)}`
      await popup.fill(INVITATION_CODE_INPUT, displayCode)
      await popup.locator(INVITATION_SUBMIT).click()

      // Binding satisfies the invitation step only — the authorization consent still follows.
      await expect(popup.locator(CONSENT_VIEW)).toBeVisible({ timeout: 10_000 })
      await expect(popup.locator(PROVIDE_INVITATION_VIEW)).toHaveCount(0)

      const authorizeButton = popup.locator(`${CONSENT_VIEW} button[type="button"]`).last()
      await expect(authorizeButton).toBeEnabled({ timeout: 15_000 })
      await authorizeButton.click()

      await popup.waitForEvent('close', { timeout: 10_000 })

      const cloudJwt = await page.evaluate((key) => localStorage.getItem(key), JWT_STORAGE_KEY)
      expect(cloudJwt, 'visitor should receive a cloud JWT after presenting an invitation').toBeTruthy()
    } finally {
      await deleteSelfHostedClaim(instanceId)
      await deleteTestUser(visitorJwt)
      await deleteTestUser(ownerJwt)
    }
  },
)

test(
  'a code that does not work leaves the visitor on the invitation step with an error',
  { tag: '@journey:invite-cloud-user' },
  async ({ page, testEmail, testPassword }) => {
    const instanceId = uuid()
    await mockMediaServerInstance(page, { instanceId, serverName: 'e2e-invitation-bad' })

    const ownerEmail = `e2e-owner-${uuid()}@test.invalid`
    const ownerJwt = await registerUser(ownerEmail, testPassword)
    await confirmUserEmail(getUserIdFromJwt(ownerJwt))
    await createSelfHostedClaim(instanceId, getUserIdFromJwt(ownerJwt))

    const visitorJwt = await registerUser(testEmail, testPassword)
    await confirmUserEmail(getUserIdFromJwt(visitorJwt))

    try {
      const popup = await signInAsVisitor(page, testEmail, testPassword)

      await expect(popup.locator(PROVIDE_INVITATION_VIEW)).toBeVisible({ timeout: 10_000 })

      await popup.fill(INVITATION_CODE_INPUT, 'zzz-zzz')
      await popup.locator(INVITATION_SUBMIT).click()

      await expect(popup.locator(`${PROVIDE_INVITATION_VIEW} .alert.error`)).toBeVisible({ timeout: 10_000 })
      await expect(popup.locator(CONSENT_VIEW)).toHaveCount(0)

      // Nothing was granted, so the parent window is still signed out.
      const cloudJwt = await page.evaluate((key) => localStorage.getItem(key), JWT_STORAGE_KEY)
      expect(cloudJwt).toBeNull()
    } finally {
      await deleteSelfHostedClaim(instanceId)
      await deleteTestUser(visitorJwt)
      await deleteTestUser(ownerJwt)
    }
  },
)

test(
  'the owner of the instance is never asked for an invitation',
  { tag: '@journey:invite-cloud-user' },
  async ({ page, testEmail, testPassword }) => {
    const instanceId = uuid()
    await mockMediaServerInstance(page, { instanceId, serverName: 'e2e-invitation-owner' })

    const ownerJwt = await registerUser(testEmail, testPassword)
    await confirmUserEmail(getUserIdFromJwt(ownerJwt))
    await createSelfHostedClaim(instanceId, getUserIdFromJwt(ownerJwt))

    try {
      const popup = await signInAsVisitor(page, testEmail, testPassword)

      await expect(popup.locator(CONSENT_VIEW)).toBeVisible({ timeout: 10_000 })
      await expect(popup.locator(PROVIDE_INVITATION_VIEW)).toHaveCount(0)
    } finally {
      await deleteSelfHostedClaim(instanceId)
      await deleteTestUser(ownerJwt)
    }
  },
)
