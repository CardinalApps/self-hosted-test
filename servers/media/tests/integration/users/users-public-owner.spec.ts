import * as request from 'supertest'

import { createTestApp, destroyTestApp, TestApp } from '../../helpers/create-app'
import { claimServerAsOwner } from '../../helpers/server-owner'

let testApp: TestApp

beforeAll(async () => {
  testApp = await createTestApp()

  await request(testApp.app.getHttpServer())
    .post('/api/v1/setup')
    .send({ serverName: 'Public Users Owner Test Server', theme: 'dark', sendAnonymousUsageData: false })

  await claimServerAsOwner(testApp)
}, 90000)

afterAll(async () => {
  await destroyTestApp(testApp)
})

describe('GET /api/v1/users/public', () => {
  it('flags the server owner from its role assignment, without the deprecated role column', async () => {
    const res = await request(testApp.app.getHttpServer())
      .get('/api/v1/users/public')
      .expect(200)

    const owners = res.body.filter((user) => user.isOwner)
    expect(owners).toHaveLength(1)
    expect(owners[0].cardinalId).toBe('cloud-owner-1')

    res.body.forEach((user) => {
      expect(user).not.toHaveProperty('role')
      expect(typeof user.isOwner).toBe('boolean')
    })
  })
})
