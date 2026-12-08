import * as request from 'supertest'
import { getRepositoryToken } from '@nestjs/typeorm'
import { Repository } from 'typeorm'

import { createTestApp, destroyTestApp, TestApp } from '../../helpers/create-app'
import { buildFakeCloudJWT } from '../../helpers/cloud-stub'
import { loginAsGuest } from '../../helpers/server-owner'
import { DatabaseService } from '../../../src/modules/database/database.service'
import { UserService } from '../../../src/modules/user/user.service'
import { User } from '../../../src/modules/user/user.entity'
import { RoleAssignment } from '../../../src/modules/rbac/role-assignment.entity'
import { OPTIONS } from '../../../src/utils/options'

/**
 * The CardinalTolkien header is whatever the caller put there. Only the cloud can say whether it
 * is a real cloud token, so a value that is not one is simply no cloud user: the request is then
 * judged on its own credentials, and never fails because of the header.
 */

let testApp: TestApp
let guestToken: string
let userRepository: Repository<User>

const LINKED_ID = 'cloud-linked-header'

function currentUser(cloudToken: string) {
  return request(testApp.app.getHttpServer())
    .get('/api/v1/users/current')
    .set('Authorization', `Bearer ${guestToken}`)
    .set('CardinalTolkien', cloudToken)
}

beforeAll(async () => {
  testApp = await createTestApp()

  await request(testApp.app.getHttpServer())
    .post('/api/v1/setup')
    .send({ serverName: 'Cloud Token Header Server', theme: 'dark', sendAnonymousUsageData: false })

  // Keeps the claim middleware from calling the cloud once owners exist below
  await testApp.moduleRef.get(DatabaseService).saveOption(OPTIONS.CLAIM_ID.name, 'test-claim-id')

  userRepository = testApp.moduleRef.get<Repository<User>>(getRepositoryToken(User))
  await userRepository.save(userRepository.create({
    userId: 'linked-header-id',
    cardinalId: LINKED_ID,
    cachedCloudUser: { subscription: 'free' } as User['cachedCloudUser'],
    cachedCloudUserAt: new Date(),
  }))

  guestToken = await loginAsGuest(testApp)
}, 90000)

afterAll(async () => {
  await destroyTestApp(testApp)
})

describe('a CardinalTolkien header that is not a usable cloud token', () => {
  it.each([
    ['is not a JWT at all', 'not-a-jwt'],
    ['has a JWT shape but no JSON payload', 'aaa.bbb.ccc'],
    ['names no cloud account', buildFakeCloudJWT({ role: 'active' })],
  ])('is ignored when it %s', async (_, cloudToken) => {
    await currentUser(cloudToken).expect(200)
  })

  it('never matches a local account', async () => {
    const userService = testApp.moduleRef.get(UserService)

    await expect(userService.getUserByCardinalJWT('not-a-jwt')).resolves.toBeNull()
    await expect(userService.getUserByCardinalJWT(buildFakeCloudJWT({ role: 'active' }))).resolves.toBeNull()
    await expect(userService.getUserByCardinalJWT(buildFakeCloudJWT({ sub: 42 }))).resolves.toBeNull()
  })

  it('still matches the account a well-formed token names', async () => {
    const found = await testApp.moduleRef.get(UserService).getUserByCardinalJWT(buildFakeCloudJWT({ sub: LINKED_ID }))

    expect(found?.cardinalId).toBe(LINKED_ID)
  })
})

// Runs last: it leaves the server with two owners
describe('an unknown cloud token on a server whose owner cannot be determined', () => {
  beforeAll(async () => {
    const assignmentRepository = testApp.moduleRef.get<Repository<RoleAssignment>>(getRepositoryToken(RoleAssignment))

    for (const username of ['header-owner-a', 'header-owner-b']) {
      const user = await userRepository.save(userRepository.create({ userId: `${username}-id`, username, password: 'password123' }))
      await assignmentRepository.save({ user, role: 'owner' })
    }
  })

  it('is ignored rather than failing the request', async () => {
    await currentUser(buildFakeCloudJWT({ sub: 'cloud-nobody-knows' })).expect(200)
  })
})
