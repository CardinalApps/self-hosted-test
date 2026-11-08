import { CloudInvitationError, CloudInvitationService } from './cloud-invitation.service'
import { InvitationsAuthError, InvitationsTokenRefresher } from './invitations-token-refresher'
import { DatabaseService } from '../database/database.service'
import { OPTIONS } from '../../utils/options'
import { INSTANCE_MISMATCH, SIGN_IN_AGAIN_MESSAGE } from '../../utils/cloudRefusal'

jest.mock('../../utils/cloud', () => ({
  ...jest.requireActual('../../utils/cloud'),
  authAPI: jest.fn(),
}))

jest.mock('@cardinalapps/topology/dist/cjs', () => ({
  ...jest.requireActual('@cardinalapps/topology/dist/cjs'),
  fetchAuthAPI: jest.fn(),
}))

import { authAPI } from '../../utils/cloud'
import { fetchAuthAPI } from '@cardinalapps/topology/dist/cjs'

const mockedAuthAPI = authAPI as jest.Mock
const mockedFetchAuthAPI = fetchAuthAPI as jest.Mock

function cloudSays(status: number, body: unknown) {
  return { status, json: async () => body }
}

function makeService(refresher: Partial<InvitationsTokenRefresher> = {}): CloudInvitationService {
  const databaseService = {
    getOption: jest.fn(async (name: string) => (name === OPTIONS.INSTANCE_ID.name ? 'instance-1' : undefined)),
    saveOption: jest.fn(async () => ({})),
  }

  return new CloudInvitationService(
    databaseService as unknown as DatabaseService,
    {
      getCurrentToken: jest.fn(async () => 'an-access-token'),
      hasServerToken: jest.fn(async () => true),
      storeServerToken: jest.fn(async () => undefined),
      clear: jest.fn(),
      ...refresher,
    } as unknown as InvitationsTokenRefresher,
  )
}

afterEach(() => {
  jest.resetAllMocks()
})

describe('CloudInvitationService claim', () => {
  it('returns the role the cloud granted', async () => {
    mockedAuthAPI.mockResolvedValue(cloudSays(200, { role: 'music_user' }))

    await expect(makeService().claim('cloud-user-1')).resolves.toEqual({ role: 'music_user' })
    expect(mockedAuthAPI).toHaveBeenCalledWith(
      '/invitations/claim',
      'POST',
      expect.objectContaining({ body: { userId: 'cloud-user-1' } }),
    )
  })

  it('keeps the cloud\'s code on a refusal', async () => {
    mockedAuthAPI.mockResolvedValue(cloudSays(404, { code: 'no_valid_invitation' }))

    const err = await makeService().claim('cloud-user-1').catch((e) => e)

    expect(err).toBeInstanceOf(CloudInvitationError)
    expect(err.cloudAnswered).toBe(true)
    expect(err.status).toBe(404)
    expect(err.code).toBe('no_valid_invitation')
  })

  it('reports a 5xx as the cloud not answering rather than as a refusal', async () => {
    mockedAuthAPI.mockResolvedValue(cloudSays(502, { message: 'bad gateway' }))

    const err = await makeService().claim('cloud-user-1').catch((e) => e)

    expect(err).toBeInstanceOf(CloudInvitationError)
    expect(err.cloudAnswered).toBe(false)
  })

  it('reports a rate limit as the cloud not answering', async () => {
    mockedAuthAPI.mockResolvedValue(cloudSays(429, { message: 'slow down' }))

    const err = await makeService().claim('cloud-user-1').catch((e) => e)

    expect(err.cloudAnswered).toBe(false)
  })

  it('reports an unreachable cloud as the cloud not answering', async () => {
    mockedAuthAPI.mockRejectedValue(new TypeError('fetch failed'))

    const err = await makeService().claim('cloud-user-1').catch((e) => e)

    expect(err).toBeInstanceOf(CloudInvitationError)
    expect(err.cloudAnswered).toBe(false)
  })

  it('reports a credential the cloud has stopped honouring as an answered refusal', async () => {
    const service = makeService({
      getCurrentToken: jest.fn(async () => {
        throw new InvitationsAuthError('revoked')
      }),
    })

    const err = await service.claim('cloud-user-1').catch((e) => e)

    expect(err).toBeInstanceOf(CloudInvitationError)
    expect(err.cloudAnswered).toBe(true)
    expect(err.status).toBe(401)
  })

  it('reports a transient refresher failure as the cloud not answering', async () => {
    const service = makeService({
      getCurrentToken: jest.fn(async () => {
        throw new Error('Cloud IDP unreachable while refreshing the invitations token')
      }),
    })

    const err = await service.claim('cloud-user-1').catch((e) => e)

    expect(err.cloudAnswered).toBe(false)
  })
})

describe('CloudInvitationService create', () => {
  it('creates the invitation the cloud returns', async () => {
    mockedAuthAPI.mockResolvedValue(cloudSays(201, { invitationId: 'inv-1', role: 'music_user' }))

    await expect(makeService().create({ role: 'music_user', expiresAt: '2026-01-01T00:00:00.000Z' }))
      .resolves.toEqual({ invitationId: 'inv-1', role: 'music_user' })
    expect(mockedAuthAPI).toHaveBeenCalledWith(
      '/invitations',
      'POST',
      expect.objectContaining({ body: { role: 'music_user', expiresAt: '2026-01-01T00:00:00.000Z' } }),
    )
  })

  it('keeps the cloud\'s code when the daily invitation limit is reached', async () => {
    mockedAuthAPI.mockResolvedValue(cloudSays(409, { code: 'daily_invitation_limit', message: 'The daily invitation limit was reached.' }))

    const err = await makeService().create({ role: 'music_user', expiresAt: '2026-01-01T00:00:00.000Z' }).catch((e) => e)

    expect(err).toBeInstanceOf(CloudInvitationError)
    expect(err.cloudAnswered).toBe(true)
    expect(err.status).toBe(409)
    expect(err.code).toBe('daily_invitation_limit')
    expect(err.message).toBe('The daily invitation limit was reached.')
  })

  it('sends the target through untouched', async () => {
    mockedAuthAPI.mockResolvedValue(cloudSays(201, { invitationId: 'inv-2', role: 'music_user', targetPublicUserId: 'kcmrvfeahwtz' }))

    await makeService().create({ role: 'music_user', expiresAt: '2026-01-01T00:00:00.000Z', targetPublicUserId: 'KCMR-VFEA-HWTZ' })

    expect(mockedAuthAPI).toHaveBeenCalledWith(
      '/invitations',
      'POST',
      expect.objectContaining({ body: { role: 'music_user', expiresAt: '2026-01-01T00:00:00.000Z', targetPublicUserId: 'KCMR-VFEA-HWTZ' } }),
    )
  })

  it('keeps the cloud\'s code when the target cannot be invited', async () => {
    mockedAuthAPI.mockResolvedValue(cloudSays(404, { code: 'target_unavailable', message: 'That account cannot be invited.' }))

    const err = await makeService().create({ role: 'music_user', expiresAt: '2026-01-01T00:00:00.000Z', targetPublicUserId: 'kcmrvfeahwtz' }).catch((e) => e)

    expect(err.cloudAnswered).toBe(true)
    expect(err.status).toBe(404)
    expect(err.code).toBe('target_unavailable')
  })

})

describe('CloudInvitationService revoke', () => {
  it('reports a miss rather than throwing', async () => {
    mockedAuthAPI.mockResolvedValue(cloudSays(404, null))

    await expect(makeService().revoke('nope')).resolves.toBe(false)
  })

  it('reports a revoked invitation', async () => {
    mockedAuthAPI.mockResolvedValue(cloudSays(204, null))

    await expect(makeService().revoke('an-id')).resolves.toBe(true)
  })

  it('throws on a claimed invitation, which cannot be revoked', async () => {
    mockedAuthAPI.mockResolvedValue(cloudSays(409, { message: 'already claimed' }))

    const err = await makeService().revoke('an-id').catch((e) => e)

    expect(err).toBeInstanceOf(CloudInvitationError)
    expect(err.status).toBe(409)
  })
})

describe('CloudInvitationService ensureServerToken', () => {
  it('does nothing when a credential is already stored', async () => {
    const service = makeService({ hasServerToken: jest.fn(async () => true) })

    await service.ensureServerToken('an-owner-jwt')

    expect(mockedFetchAuthAPI).not.toHaveBeenCalled()
  })

  it('mints with the caller\'s cloud token and stores what comes back', async () => {
    const storeServerToken = jest.fn(async () => undefined)
    const service = makeService({ hasServerToken: jest.fn(async () => false), storeServerToken })
    mockedFetchAuthAPI.mockResolvedValue(cloudSays(201, { serverToken: 'the-server-token' }))

    await service.ensureServerToken('an-owner-jwt')

    expect(mockedFetchAuthAPI).toHaveBeenCalledWith(
      '/user/server-tokens',
      'POST',
      expect.anything(),
      expect.objectContaining({
        body: { instanceId: 'instance-1', purpose: 'invitations' },
        headers: expect.objectContaining({ Authorization: 'Bearer an-owner-jwt' }),
      }),
    )
    expect(storeServerToken).toHaveBeenCalledWith('the-server-token')
  })

  it('says who has to do this when the cloud refuses the mint', async () => {
    const service = makeService({ hasServerToken: jest.fn(async () => false) })
    mockedFetchAuthAPI.mockResolvedValue(cloudSays(403, { code: 'not_the_owner' }))

    const err = await service.ensureServerToken('a-members-jwt').catch((e) => e)

    expect(err).toBeInstanceOf(CloudInvitationError)
    expect(err.status).toBe(403)
    expect(err.message).toContain('owner')
  })

  it('asks for a fresh sign-in, not the owner, when the cloud refuses a sign-in that is not this server\'s', async () => {
    const service = makeService({ hasServerToken: jest.fn(async () => false) })
    mockedFetchAuthAPI.mockResolvedValue(cloudSays(403, { code: INSTANCE_MISMATCH }))

    const err = await service.ensureServerToken('an-old-owner-jwt').catch((e) => e)

    expect(err).toBeInstanceOf(CloudInvitationError)
    expect(err.message).toBe(SIGN_IN_AGAIN_MESSAGE)
  })

  it('reports an unreachable cloud as the cloud not answering', async () => {
    const service = makeService({ hasServerToken: jest.fn(async () => false) })
    mockedFetchAuthAPI.mockRejectedValue(new TypeError('fetch failed'))

    const err = await service.ensureServerToken('an-owner-jwt').catch((e) => e)

    expect(err.cloudAnswered).toBe(false)
  })
})
