import { test, expect } from '@playwright/test'

import { expectSignedIn, goToTab, libraryCards, openLogin, signInAsGuest, signInWithPassword } from './fixtures/app'
import { cinemaCounts, withLocalUser } from './fixtures/server'

/*
  Arriving, signing in and out, and switching account, on the self-hosted build against a real Media
  Server.
*/

test('a visitor reaches the login at /cinema, signs in as the guest and finds the indexed movies', async ({ page }) => {
  const counts = await cinemaCounts()
  expect(counts.movies).toBeGreaterThan(0)

  await openLogin(page)
  await expect(page.getByTestId('login-with-guest-button')).toBeVisible()
  await expect(page.getByTestId('login-with-local-account-button')).toBeVisible()

  await page.getByTestId('login-with-guest-button').click()
  await expectSignedIn(page)
  await expect(page.getByTestId('nav-tab-watch-now')).toHaveAttribute('aria-current', 'page')
  await expect(page.getByTestId('watch-now-page')).toBeVisible()

  await goToTab(page, 'movies')
  await expect(page).toHaveURL(/\/cinema\/movies$/)
  const cards = await libraryCards(page, 'movies')
  await expect(page.getByTestId('library-status')).toHaveAttribute('data-total', String(counts.movies))
  expect(await cards.count()).toBeGreaterThan(0)
  await expect(cards.first()).toHaveAttribute('data-key', /^movie:[0-9a-f-]{36}$/)
})

test('a local account signs in with its username and password', async ({ page }) => {
  await withLocalUser(async ({ username, password }) => {
    const login = page.waitForResponse((response) => response.url().endsWith('/api/v1/auth/login') && response.request().method() === 'POST')
    await signInWithPassword(page, username, password)
    expect((await login).status()).toBe(201)

    await page.getByTestId('user-menu-avatar').click()
    await expect(page.getByTestId('user-menu')).toBeVisible()
    await expect(page.getByTestId('user-menu-account-name')).toBeVisible()
  })
})

test('a wrong password keeps the visitor on the login', async ({ page }) => {
  await withLocalUser(async ({ username }) => {
    await openLogin(page)
    await page.getByTestId('login-with-local-account-button').click()
    const form = page.getByTestId('credentials-form')
    await form.locator('input[name="username"]').fill(username)
    await form.locator('input[name="password"]').fill('not-the-password')
    const refused = page.waitForResponse((response) => response.url().endsWith('/api/v1/auth/login') && response.request().method() === 'POST')
    await form.locator('button[type="submit"]').click()
    expect((await refused).ok()).toBe(false)
    await expect(form.locator('input[name="password"]')).toHaveAttribute('aria-invalid', 'true')
    await expect(page).toHaveURL(/\/cinema\/login$/)
    await expect(page.getByTestId('app-shell')).toHaveCount(0)
  })
})

test('Log out in the user menu ends the session and returns to the login', async ({ page }) => {
  await signInAsGuest(page)

  await page.getByTestId('user-menu-avatar').click()
  const loggedOut = page.waitForResponse((response) => response.url().endsWith('/api/v1/auth/logout'))
  await page.getByTestId('user-menu-log-out').click()
  expect((await loggedOut).ok()).toBe(true)
  await expect(page).toHaveURL(/\/cinema\/login$/, { timeout: 15_000 })
  await expect(page.getByTestId('app-shell')).toHaveCount(0)

  // The session is gone from the server too, so a reload stays signed out
  await page.reload()
  await expect(page).toHaveURL(/\/cinema\/login$/, { timeout: 20_000 })
  await expect(page.getByTestId('login-with-guest-button')).toBeVisible()
})

test("Who's watching switches from a local account to the guest", async ({ page }) => {
  await withLocalUser(async ({ username, password }) => {
    await signInWithPassword(page, username, password)

    await page.getByTestId('user-menu-avatar').click()
    await page.getByTestId('user-menu-whos-watching').click()
    await expect(page).toHaveURL(/\/cinema\/login$/)
    await expect(page.getByTestId('login-current-session')).toBeVisible()

    const switched = page.waitForResponse((response) => response.url().endsWith('/api/v1/auth/login') && response.request().method() === 'POST')
    await page.getByTestId('login-with-guest-button').click()
    const body = await (await switched).json() as { user: { designation: string | null } }
    expect(body.user.designation).toBe('guest_account')
    await expectSignedIn(page)
  })
})
