import * as request from 'supertest'
import { getRepositoryToken } from '@nestjs/typeorm'
import { Repository } from 'typeorm'

import { createTestApp, destroyTestApp, TestApp } from '../../helpers/create-app'
import { installCloudStub } from '../../helpers/cloud-stub'
import { buildOwnerCloudJWT } from '../../helpers/server-owner'
import { UserService } from '../../../src/modules/user/user.service'
import { CloudUserService } from '../../../src/modules/user/cloud-user.service'
import { User } from '../../../src/modules/user/user.entity'
import { RBACService } from '../../../src/modules/rbac/rbac.service'
import { RoleAssignment } from '../../../src/modules/rbac/role-assignment.entity'

let testApp: TestApp
let authToken: string

beforeAll(async () => {
  testApp = await createTestApp()

  await request(testApp.app.getHttpServer())
    .post('/api/v1/setup')
    .send({ serverName: 'Users Test Server', theme: 'dark', sendAnonymousUsageData: false })

  const userService = testApp.moduleRef.get(UserService)
  const guestAccount = await userService.getGuestAccount()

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
// POST /api/v1/users
// -------------------------------------------------------------------------

describe('POST /api/v1/users', () => {
  it('returns 201 with the created user', async () => {
    const res = await request(testApp.app.getHttpServer())
      .post('/api/v1/users')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ username: 'newuser', password: 'password123', role: 'administrator' })
      .expect(201)

    expect(res.body).toHaveProperty('userId')
    expect(res.body).toHaveProperty('username', 'newuser')
    expect(res.body).not.toHaveProperty('password')
  })

  it('returns 403 without auth', () => {
    return request(testApp.app.getHttpServer())
      .post('/api/v1/users')
      .send({ username: 'unauthorized', password: 'password123', role: 'administrator' })
      .expect(401)
  })

  it('returns 400 when the role is owner, which nobody can hand out', async () => {
    await request(testApp.app.getHttpServer())
      .post('/api/v1/users')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ username: 'second-owner', password: 'password123', role: 'owner' })
      .expect(400)

    expect(await testApp.moduleRef.get(UserService).getUserByLocalUsername('second-owner')).toBeNull()
    expect(await testApp.moduleRef.get(RBACService).getRoleAssignments('owner')).toHaveLength(0)
  })

  it('returns 400 when the role does not exist', async () => {
    await request(testApp.app.getHttpServer())
      .post('/api/v1/users')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ username: 'made-up-role', password: 'password123', role: 'not_a_real_role' })
      .expect(400)
  })
})

// -------------------------------------------------------------------------
// UserService.createUser
// -------------------------------------------------------------------------

describe('creating a user', () => {
  it('throws, and leaves no account behind, when the role cannot be assigned', async () => {
    const userService = testApp.moduleRef.get(UserService)

    await expect(userService.createUser({
      dto: { username: 'unassignable', password: 'password123', role: 'owner' },
    })).rejects.toThrow()

    expect(await userService.getUserByLocalUsername('unassignable')).toBeNull()
  })
})

// -------------------------------------------------------------------------
// More than one owner. Runs last: it leaves the server in that state.
// -------------------------------------------------------------------------

describe('a server that somehow has two owners', () => {
  const STRANGER_ID = 'cloud-stranger-two-owners'

  beforeAll(async () => {
    const userRepository = testApp.moduleRef.get<Repository<User>>(getRepositoryToken(User))
    const assignmentRepository = testApp.moduleRef.get<Repository<RoleAssignment>>(getRepositoryToken(RoleAssignment))

    for (const username of ['owner-a', 'owner-b']) {
      const user = await userRepository.save(userRepository.create({ userId: `${username}-id`, username, password: 'password123' }))
      await assignmentRepository.save({ user, role: 'owner' })
    }

    jest.spyOn(testApp.moduleRef.get(CloudUserService), 'getCardinalCloudUser')
      .mockResolvedValue({ userId: STRANGER_ID, role: 'active', confirmedEmail: true, subscription: 'free' })
  })

  it('does not read as a server with no owner', async () => {
    await expect(testApp.moduleRef.get(UserService).getServerOwner()).rejects.toThrow()
  })

  it('does not let the next Cardinal account claim it', async () => {
    const stub = installCloudStub(() => ({ status: 201, body: { claimId: 'claim-1' } }))

    try {
      await request(testApp.app.getHttpServer())
        .post('/api/v1/auth/login')
        .set('cardinal-app', 'admin')
        .send({ cardinalJWT: buildOwnerCloudJWT(STRANGER_ID) })
        .expect(403)
    } finally {
      stub.restore()
    }

    expect(await testApp.moduleRef.get(UserService).getUserByCardinalId(STRANGER_ID)).toBeNull()
  })
})
