import * as request from 'supertest'
import { getRepositoryToken } from '@nestjs/typeorm'
import { Repository } from 'typeorm'

import { createTestApp, destroyTestApp, TestApp } from '../../helpers/create-app'
import { buildFakeCloudJWT } from '../../helpers/cloud-stub'
import { CloudUserService } from '../../../src/modules/user/cloud-user.service'
import { CloudInvitationError, CloudInvitationService } from '../../../src/modules/invitation/cloud-invitation.service'
import { SettingsService } from '../../../src/modules/settings/settings.service'
import { UserService } from '../../../src/modules/user/user.service'
import { User } from '../../../src/modules/user/user.entity'
import { CardinalApp } from '../../../src/utils/apps'
import { AUTH_ERROR_CODE } from '../../../src/modules/auth/types'

/**
 * The SSO paths where an unknown Cardinal account meets a server that already
 * has an owner: the seat ceiling (path 3), and the invitation gate (path 4).
 */

let testApp: TestApp
let cloudInvitationService: CloudInvitationService
let settingsService: SettingsService
let userRepository: Repository<User>
let claimSpy: jest.SpyInstance

const OWNER_ID = 'cloud-owner-sso-join'

// Every cloud account these tests know about, keyed by the id its token carries
const cloudUsers: Record<string, Record<string, unknown>> = {
  [OWNER_ID]: { userId: OWNER_ID, role: 'active', confirmedEmail: true, subscription: 'pro' },
}

function tokenFor(cloudUserId: string): string {
  return buildFakeCloudJWT({
    sub: cloudUserId,
    userId: cloudUserId,
    role: 'active',
    sso: true,
    exp: Math.floor(Date.now() / 1000) + 3600,
    iat: Math.floor(Date.now() / 1000),
  })
}

// Registers a joiner with the cloud stub and hands back their token
function joiner(cloudUserId: string): string {
  cloudUsers[cloudUserId] = { userId: cloudUserId, role: 'active', confirmedEmail: true, subscription: 'free' }
  return tokenFor(cloudUserId)
}

function login(cardinalJWT: string, app: 'admin' | 'music' = 'music') {
  return request(testApp.app.getHttpServer())
    .post('/api/v1/auth/login')
    .set('cardinal-app', app)
    .send({ cardinalJWT })
}

async function setOwnerSubscription(slug: string): Promise<void> {
  const owner = await testApp.moduleRef.get(UserService).getServerOwner()
  await userRepository.update(
    { userId: owner.userId },
    { cachedCloudUser: { ...owner.cachedCloudUser, subscription: slug } },
  )
}

beforeAll(async () => {
  testApp = await createTestApp()

  await request(testApp.app.getHttpServer())
    .post('/api/v1/setup')
    .send({ serverName: 'SSO Join Server', theme: 'dark', sendAnonymousUsageData: false })

  cloudInvitationService = testApp.moduleRef.get(CloudInvitationService)
  settingsService = testApp.moduleRef.get(SettingsService)
  userRepository = testApp.moduleRef.get<Repository<User>>(getRepositoryToken(User))

  jest.spyOn(testApp.moduleRef.get(CloudUserService), 'getCardinalCloudUser')
    .mockImplementation(async (jwt: string) => {
      const payload = JSON.parse(Buffer.from(jwt.split('.')[1], 'base64url').toString())
      return cloudUsers[payload.userId] || null
    })
}, 90000)

beforeEach(() => {
  claimSpy = jest.spyOn(cloudInvitationService, 'claim')
})

afterEach(() => {
  claimSpy.mockRestore()
})

afterAll(async () => {
  await destroyTestApp(testApp)
})

// -------------------------------------------------------------------------
// Path 2 — claiming an unowned server
// -------------------------------------------------------------------------

describe('claiming an unowned server', () => {
  it('makes the first Cardinal account the owner without consulting invitations', async () => {
    const res = await login(tokenFor(OWNER_ID), 'admin').expect(201)

    expect(res.body).toHaveProperty('JWT')
    expect(claimSpy).not.toHaveBeenCalled()

    const owner = await testApp.moduleRef.get(UserService).getServerOwner()
    expect(owner.cardinalId).toBe(OWNER_ID)
  })

  it('logs the owner back in without consulting invitations', async () => {
    await login(tokenFor(OWNER_ID), 'admin').expect(201)

    expect(claimSpy).not.toHaveBeenCalled()
  })
})

// -------------------------------------------------------------------------
// Path 3 — the seat ceiling
// -------------------------------------------------------------------------

describe('a server with no seats left', () => {
  beforeAll(async () => {
    await setOwnerSubscription('free')
  })

  afterAll(async () => {
    await setOwnerSubscription('pro')
  })

  it('refuses the join before it looks for an invitation', async () => {
    await login(joiner('cloud-joiner-no-seats')).expect(403)

    expect(claimSpy).not.toHaveBeenCalled()
    expect(await userRepository.findOneBy({ cardinalId: 'cloud-joiner-no-seats' })).toBeNull()
  })
})

// -------------------------------------------------------------------------
// Path 4 — the invitation gate
// -------------------------------------------------------------------------

describe('a new Cardinal account joining a claimed server', () => {
  afterEach(async () => {
    await settingsService.set(CardinalApp.ADMIN, { cloud_accounts_can_join: true })
  })

  it('refuses the join when the server is not accepting new Cardinal accounts', async () => {
    await settingsService.set(CardinalApp.ADMIN, { cloud_accounts_can_join: false })

    await login(joiner('cloud-joiner-gate-off')).expect(403)

    expect(claimSpy).not.toHaveBeenCalled()
    expect(await userRepository.findOneBy({ cardinalId: 'cloud-joiner-gate-off' })).toBeNull()
  })

  it('creates the local account with the role the invitation granted', async () => {
    claimSpy.mockResolvedValue({ role: 'music_user' })

    const res = await login(joiner('cloud-joiner-happy')).expect(201)

    expect(res.body).toHaveProperty('JWT')

    const created = await testApp.moduleRef.get(UserService).getUserByCardinalId('cloud-joiner-happy')
    expect(created.roles.map((assignment) => assignment.role)).toEqual(['music_user'])
  })

  it('refuses the join when the joiner holds no valid invitation', async () => {
    claimSpy.mockRejectedValue(
      new CloudInvitationError('no invitation', true, 404, 'no_valid_invitation'),
    )

    await login(joiner('cloud-joiner-uninvited')).expect(403)

    expect(await userRepository.findOneBy({ cardinalId: 'cloud-joiner-uninvited' })).toBeNull()
  })

  it('refuses the join when the cloud refuses the claim with an unrecognized code', async () => {
    claimSpy.mockRejectedValue(
      new CloudInvitationError('refused', true, 409, 'some_future_code'),
    )

    await login(joiner('cloud-joiner-cloud-refused')).expect(403)

    expect(await userRepository.findOneBy({ cardinalId: 'cloud-joiner-cloud-refused' })).toBeNull()
  })

  it('fails closed with a coded refusal when the cloud cannot be reached', async () => {
    claimSpy.mockRejectedValue(
      new CloudInvitationError('The Cardinal cloud could not be reached.', false),
    )

    const res = await login(joiner('cloud-joiner-outage')).expect(503)

    expect(res.body.code).toBe(AUTH_ERROR_CODE.CLOUD_UNAVAILABLE)
    expect(await userRepository.findOneBy({ cardinalId: 'cloud-joiner-outage' })).toBeNull()
  })

  it('refuses the join when the invitation names the owner role', async () => {
    claimSpy.mockResolvedValue({ role: 'owner' })

    await login(joiner('cloud-joiner-owner-role')).expect(403)

    expect(await userRepository.findOneBy({ cardinalId: 'cloud-joiner-owner-role' })).toBeNull()
  })

  it('refuses the join when the invitation names a role this server does not have', async () => {
    claimSpy.mockResolvedValue({ role: 'not_a_real_role' })

    await login(joiner('cloud-joiner-unknown-role')).expect(403)

    expect(await userRepository.findOneBy({ cardinalId: 'cloud-joiner-unknown-role' })).toBeNull()
  })

  it('refuses the join when the cloud answers without a role at all', async () => {
    claimSpy.mockResolvedValue({} as { role: string })

    await login(joiner('cloud-joiner-no-role')).expect(403)

    expect(await userRepository.findOneBy({ cardinalId: 'cloud-joiner-no-role' })).toBeNull()
  })
})
