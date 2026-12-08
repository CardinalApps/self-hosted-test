import { expect, test } from '@playwright/test'

import { signInToDemo, standInForDemo } from './fixtures/demo'

/*
  The session with the Media Server on the Cardinal-hosted build. An access token lasts 15 minutes,
  so a request the server refuses as expired has to renew the session and be sent again. The demo
  renews by signing its public account in again.
*/
test.describe('The server session', () => {
  test('a request refused as expired renews the session and is sent again', async ({ page }) => {
    let refused = false
    const demo = await standInForDemo(page, {
      override: (request) => {
        if (request.path === '/api/v1/cinema/movies' && request.query.get('orderBy') !== 'createdAt' && !refused) {
          refused = true
          return { status: 401, body: {} }
        }
        return undefined
      },
    })
    await signInToDemo(page)
    const signIns = demo.to('/auth/login', 'POST').length

    await page.getByTestId('nav-tab-movies').click()

    await expect(page.getByTestId('library-grid').getByTestId('poster-card').first()).toBeVisible()
    expect(refused).toBe(true)
    expect(demo.to('/auth/login', 'POST')).toHaveLength(signIns + 1)
  })

  test('the app asks the server for its settings and its live events once signed in', async ({ page }) => {
    const demo = await standInForDemo(page)
    await signInToDemo(page)

    await expect.poll(() => demo.to('/settings/cinema', 'GET').length).toBeGreaterThan(0)
    await expect.poll(() => demo.to('/events/subscribe', 'GET').length).toBeGreaterThan(0)
  })
})
