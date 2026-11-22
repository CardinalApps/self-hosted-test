import { test, expect } from '@playwright/test'

import type { Route } from '@playwright/test'

/*
  A visitor with no Cardinal account presses the demo on the signed-out landing and lands in the
  app shell, signed in to the demo as its public account. The demo server is stood in for: what is
  under test is the gate's walk to it, not the live demo's content or roles.

  Asserted through data-testid and requests only. Nothing here reads a user-facing string.
*/

const DEMO = 'https://media-server-demo.cardinalapps.io'

const unsignedJwt = () => {
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url')
  return `${encode({ alg: 'none' })}.${encode({ uid: 'everyone', exp: Math.floor(Date.now() / 1000) + 900 })}.sig`
}

const reply = (route: Route, status: number, body: unknown) => route.fulfill({
  status,
  contentType: 'application/json',
  headers: {
    'access-control-allow-origin': route.request().headers().origin ?? '*',
    'access-control-allow-credentials': 'true',
    'access-control-allow-headers': route.request().headers()['access-control-request-headers'] ?? '*',
    'access-control-allow-methods': 'GET,HEAD,PUT,PATCH,POST,DELETE',
  },
  body: JSON.stringify(body),
})

test('a visitor opens the demo from the landing and reaches the app shell', async ({ page }) => {
  const demoRequests: { path: string, cloudToken: boolean, body: string | null }[] = []

  await page.route(`${DEMO}/**`, (route) => {
    const request = route.request()
    const path = new URL(request.url()).pathname

    if (request.method() === 'OPTIONS') return reply(route, 204, {})

    demoRequests.push({ path, cloudToken: 'cardinaltolkien' in request.headers(), body: request.postData() })

    if (path === '/api/v1/instance') return reply(route, 200, { instanceId: 'demo-instance', serverName: 'demo' })
    if (path === '/api/v1/auth/login') {
      return reply(route, 201, { JWT: unsignedJwt(), scope: 'local', user: { userId: 'everyone', username: 'everyone', roles: [{ role: 'newcomer' }] } })
    }
    if (path === '/api/v1/auth/refresh') return reply(route, 401, {})
    if (path.startsWith('/api/v1/user')) return reply(route, 200, { userId: 'everyone', username: 'everyone', roles: [{ role: 'newcomer' }] })

    return reply(route, 200, {})
  })

  await page.goto('/')
  await page.click('[data-testid="cloud-gate-demo"]')

  await expect(page.locator('[data-testid="user-menu-avatar"]')).toBeVisible({ timeout: 20_000 })

  const login = demoRequests.find((request) => request.path === '/api/v1/auth/login')
  expect(JSON.parse(login?.body ?? '{}')).toEqual({ username: 'everyone', password: 'demo' })
  expect(demoRequests.every((request) => !request.cloudToken)).toBe(true)

  // The gate is gone, and the way back to it is in the user menu.
  await expect(page.locator('.cloud-gate')).toHaveCount(0)
  await page.click('[data-testid="user-menu-avatar"]')
  await page.click('[data-testid="user-menu-switch-server"]')
  await expect(page.locator('[data-testid="cloud-gate-demo"]')).toBeVisible()
})
