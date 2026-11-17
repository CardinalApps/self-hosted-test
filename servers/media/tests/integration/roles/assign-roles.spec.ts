import * as request from 'supertest'

import { createTestApp, destroyTestApp, TestApp } from '../../helpers/create-app'
import { UserService } from '../../../src/modules/user/user.service'
import { User } from '../../../src/modules/user/user.entity'
import { RBACService } from '../../../src/modules/rbac/rbac.service'

let testApp: TestApp
let authToken: string
let regularUserId: string

beforeAll(async () => {
  testApp = await createTestApp()

  await request(testApp.app.getHttpServer())
    .post('/api/v1/setup')
    .send({ serverName: 'Roles Test Server', theme: 'dark', sendAnonymousUsageData: false })

  const userService = testApp.moduleRef.get(UserService)
  const guestAccount = await userService.getGuestAccount()

  const regularUser = await userService.createUser({
    dto: { username: 'role-test-user', password: 'password123', role: 'media_apps_user' },
  })
  if (!regularUser) throw new Error('Test setup failed: could not create regular user')
  regularUserId = regularUser.userId

  const loginRes = await request(testApp.app.getHttpServer())
    .post('/api/v1/auth/login')
    .set('cardinal-app', 'admin')
    .send({ userId: guestAccount.userId })
    .expect(201)

  authToken = loginRes.body.JWT
}, 90000)

afterAll(async () => {
  await destroyTestApp(testApp)
})

// -------------------------------------------------------------------------
// POST /api/v1/roles/:role/assignments
// -------------------------------------------------------------------------

describe('POST /api/v1/roles/:role/assignments', () => {
  it('returns 201 with the new assignment', async () => {
    const res = await request(testApp.app.getHttpServer())
      .post('/api/v1/roles/administrator/assignments')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ userIds: [regularUserId] })
      .expect(201)

    expect(Array.isArray(res.body)).toBe(true)
    expect(res.body[0]).toHaveProperty('role', 'administrator')
  })

  it('returns 403 when assigning a non-assignable role', () => {
    return request(testApp.app.getHttpServer())
      .post('/api/v1/roles/owner/assignments')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ userIds: [regularUserId] })
      .expect(403)
  })

  it('returns 400 when userIds is missing', () => {
    return request(testApp.app.getHttpServer())
      .post('/api/v1/roles/administrator/assignments')
      .set('Authorization', `Bearer ${authToken}`)
      .send({})
      .expect(400)
  })

  it('returns 403 without auth', () => {
    return request(testApp.app.getHttpServer())
      .post('/api/v1/roles/administrator/assignments')
      .send({ userIds: [regularUserId] })
      .expect(401)
  })
})

// -------------------------------------------------------------------------
// RBACService.assignRole
// -------------------------------------------------------------------------

describe('RBACService.assignRole', () => {
  it('refuses a role that is not assignable', async () => {
    const userService = testApp.moduleRef.get(UserService)
    const user = await userService.getUserByLocalId(regularUserId)

    await expect(testApp.moduleRef.get(RBACService).assignRole('owner', [user])).rejects.toThrow()

    expect((await userService.getUserByLocalId(regularUserId)).roles.map((r) => r.role)).not.toContain('owner')
  })

  it('answers for every user, including one that already holds the role', async () => {
    const userService = testApp.moduleRef.get(UserService)
    const holder = await userService.getUserByLocalId(regularUserId)
    const newcomer = await userService.createUser({
      dto: { username: 'role-test-second-user', password: 'password123', role: 'newcomer' },
    })

    const assignments = await testApp.moduleRef.get(RBACService).assignRole('media_apps_user', [holder, newcomer])

    expect(assignments).toHaveLength(2)
    expect(assignments.map((assignment) => assignment.role)).toEqual(['media_apps_user', 'media_apps_user'])
  })

  it('throws when the assignment cannot be written', async () => {
    const unsaved = { id: 987654, userId: 'never-saved' } as User

    await expect(testApp.moduleRef.get(RBACService).assignRole('newcomer', [unsaved])).rejects.toThrow()
  })
})
