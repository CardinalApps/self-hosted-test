import { test, expect, loginAsGuest } from '@cardinalapps/e2e-helpers'
import type { Page, Route } from '@playwright/test'

import { gotoCloudServices, pretendCloudLoggedIn, signOutOfCloud } from './fixtures'

/*
 * The Online artwork card: the switch that mints and revokes this server's Catalog credential, and
 * the personal provider keys the server stores write-only. The harness has no Cardinal Cloud, so the
 * Media Server's catalog routes are served from here in the server's own shapes.
 *
 * Nothing here asserts on user-facing copy — localization is coming.
 */

const CARD = '#online-artwork-card'
const STATUS = '[data-testid="online-artwork-status"]'
const PROVIDER = '[data-testid="online-artwork-provider-fanart"]'
const PERSONAL_KEY = 'personalkey0123456789'

type Calls = { enables: number, disables: number, keys: { method: string, body: unknown }[] }

const json = (route: Route, status: number, body: unknown) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })

async function stubCatalog(page: Page, options: { enabled?: boolean } = {}): Promise<Calls> {
  const calls: Calls = { enables: 0, disables: 0, keys: [] }
  let enabled = options.enabled ?? false
  let keySet = false

  const status = () => ({
    enabled,
    connected: enabled,
    reachable: true,
    providers: [{
      id: 'fanart',
      name: 'fanart.tv',
      url: 'https://fanart.tv',
      logoUrl: null,
      attribution: 'Artwork from fanart.tv.',
      contributeUrl: 'https://fanart.tv',
      personalKeyUrl: 'https://fanart.tv/get-an-api-key/',
      kinds: ['poster'],
      personalKey: keySet ? { set: true, last4: '6789' } : { set: false, last4: null },
    }],
  })

  await page.route('**/api/v1/catalog/status', (route) => json(route, 200, status()))
  await page.route('**/api/v1/catalog/enable', (route) => {
    calls.enables += 1
    enabled = true
    return json(route, 201, status())
  })
  await page.route('**/api/v1/catalog/disable', (route) => {
    calls.disables += 1
    enabled = false
    return json(route, 201, { ...status(), warnings: [] })
  })
  await page.route('**/api/v1/catalog/providers/fanart/key', (route) => {
    const method = route.request().method()
    calls.keys.push({ method, body: route.request().postDataJSON() })
    keySet = method === 'PUT'
    return json(route, 200, status())
  })

  return calls
}

test(
  'the online artwork switch is locked for a session with no cloud login',
  { tag: '@journey:online-artwork-card' },
  async ({ page }) => {
    await signOutOfCloud(page)
    await stubCatalog(page)

    await loginAsGuest(page)
    await gotoCloudServices(page)

    await expect(
      page.locator(`${CARD} label.toggle-switch.disabled`).filter({ has: page.locator('input[name="enable-online-artwork"]') }),
    ).toBeVisible({ timeout: 10_000 })
  },
)

test(
  'turning online artwork on asks the server to mint its credential',
  { tag: '@journey:online-artwork-card' },
  async ({ page }) => {
    const calls = await stubCatalog(page)

    await loginAsGuest(page)
    await pretendCloudLoggedIn(page)
    await gotoCloudServices(page)

    await expect(page.locator(STATUS)).toHaveAttribute('data-state', 'off', { timeout: 10_000 })
    await page.locator(`${CARD} label.toggle-switch`).filter({ has: page.locator('input[name="enable-online-artwork"]') }).click()

    await expect(page.locator(STATUS)).toHaveAttribute('data-state', 'on', { timeout: 10_000 })
    expect(calls.enables).toBe(1)
  },
)

test(
  'turning it off asks first, then tells the server',
  { tag: '@journey:online-artwork-card' },
  async ({ page }) => {
    const calls = await stubCatalog(page, { enabled: true })

    await loginAsGuest(page)
    await pretendCloudLoggedIn(page)
    await gotoCloudServices(page)

    await expect(page.locator(STATUS)).toHaveAttribute('data-state', 'on', { timeout: 10_000 })
    await page.locator(`${CARD} label.toggle-switch`).filter({ has: page.locator('input[name="enable-online-artwork"]') }).click()

    // Nothing is sent until the confirmation is accepted
    expect(calls.disables).toBe(0)
    await page.locator('[data-testid="confirm-confirm"]').click()

    await expect(page.locator(STATUS)).toHaveAttribute('data-state', 'off', { timeout: 10_000 })
    expect(calls.disables).toBe(1)
  },
)

test(
  'a personal key is sent once and never shown again',
  { tag: '@journey:online-artwork-card' },
  async ({ page }) => {
    const calls = await stubCatalog(page, { enabled: true })

    await loginAsGuest(page)
    await gotoCloudServices(page)

    await expect(page.locator(PROVIDER)).toHaveAttribute('data-key-set', 'false', { timeout: 10_000 })
    await page.locator(`${PROVIDER} input[name="catalog-key-fanart"]`).fill(PERSONAL_KEY)
    await page.locator(`${PROVIDER} input[name="catalog-key-fanart"]`).press('Enter')

    await expect(page.locator(PROVIDER)).toHaveAttribute('data-key-set', 'true', { timeout: 10_000 })
    expect(calls.keys).toEqual([{ method: 'PUT', body: { key: PERSONAL_KEY } }])
    await expect(page.locator(`${PROVIDER} input[name="catalog-key-fanart"]`)).toHaveValue('')
    expect(await page.locator(CARD).innerText()).not.toContain(PERSONAL_KEY)
  },
)
