import { test, expect } from '@playwright/test'

import type { Route } from '@playwright/test'

/*
  The branded server list: a visitor with no Cardinal account opens the demo from its row under
  Public, lands signed in to it as its public account, and comes back to the list through the user
  menu's Switch server, with the demo marked as the current server. The demo server is stood in for,
  as in the legacy cloud suite.

  Asserted through data-testid, roles and requests only. Nothing here reads a user-facing string.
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

test('a visitor opens the demo from the server list and comes back to it from the user menu', async ({ page }) => {
  const demoRequests: { path: string, cloudToken: boolean, body: string | null }[] = []
  const user = { userId: 'everyone', username: 'everyone', roles: [{ role: 'newcomer' }] }

  await page.route(`${DEMO}/**`, (route) => {
    const request = route.request()
    const path = new URL(request.url()).pathname

    if (request.method() === 'OPTIONS') return reply(route, 204, {})

    demoRequests.push({ path, cloudToken: 'cardinaltolkien' in request.headers(), body: request.postData() })

    if (path === '/api/v1/instance') return reply(route, 200, { instanceId: 'demo-instance', serverName: 'demo' })
    if (path === '/api/v1/health') return reply(route, 200, { state: 'normal', update: {} })
    if (path === '/api/v1/users/public') return reply(route, 200, [user])
    if (path === '/api/v1/auth/login') return reply(route, 201, { JWT: unsignedJwt(), scope: 'local', user })
    if (path === '/api/v1/auth/refresh') return reply(route, 401, {})
    if (path.startsWith('/api/v1/user')) return reply(route, 200, user)

    return reply(route, 200, {})
  })

  await page.goto('/')

  const demoRow = page.getByTestId('cloud-gate-demo-row')
  await expect(demoRow).toHaveAttribute('data-status', 'reachable', { timeout: 20_000 })
  await page.getByTestId('cloud-gate-demo').click()

  await expect(page.getByTestId('user-menu-avatar')).toBeVisible({ timeout: 20_000 })
  await expect(page.getByTestId('branded-signed-in')).toBeVisible()

  const login = demoRequests.find((request) => request.path === '/api/v1/auth/login')
  expect(JSON.parse(login?.body ?? '{}')).toEqual({ username: 'everyone', password: 'demo' })
  expect(demoRequests.every((request) => !request.cloudToken)).toBe(true)

  await expect(page.getByTestId('cloud-gate-list')).toHaveCount(0)
  await page.getByTestId('user-menu-avatar').click()
  await page.getByTestId('user-menu-switch-server').click()

  await expect(page.getByTestId('cloud-gate-demo')).toBeVisible()
  await expect(demoRow).toHaveAttribute('data-current', '')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
})
