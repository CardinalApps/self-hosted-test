import { Logger } from '@nestjs/common'

import { ClaimService } from './claim.service'
import { DatabaseService } from '../database/database.service'
import { SettingsService } from '../settings/settings.service'
import { EventService } from '../event/event.service'
import { UserService } from '../user/user.service'
import { authAPI } from '../../utils/cloud'
import { OPTIONS } from '../../utils/options'
import { CLAIM_NEEDS_SERVER_SIGN_IN } from '../../utils/cloudRefusal'

jest.mock('../../utils/cloud', () => ({ authAPI: jest.fn() }))

const mockedAuthAPI = authAPI as jest.Mock

function makeService() {
  const options: Record<string, string> = { [OPTIONS.INSTANCE_ID.name]: 'instance-1' }
  const service = new ClaimService(
    { getOption: jest.fn(async (name: string) => options[name] ?? null), saveOption: jest.fn() } as unknown as DatabaseService,
    { get: jest.fn(async () => 'Living Room') } as unknown as SettingsService,
    { subscribePrivate: jest.fn() } as unknown as EventService,
    { getServerOwner: jest.fn(async () => ({ id: 'owner' })) } as unknown as UserService,
  )
  return service
}

const settle = () => new Promise((resolve) => setImmediate(resolve))

beforeEach(() => {
  mockedAuthAPI.mockReset()
  jest.spyOn(Logger, 'warn').mockImplementation(() => undefined)
})

afterEach(() => {
  jest.restoreAllMocks()
})

describe('ClaimService', () => {
  /* Every request that carries a cloud token retries an unfinished claim. A token the cloud will
     never claim with, such as one from a mobile app, would otherwise be sent on every request. */
  it('stops sending a token the cloud refused as not a sign-in to this server', async () => {
    const service = makeService()
    mockedAuthAPI.mockRejectedValue({ code: 'instance_mismatch', message: 'This token was not issued for this server.' })

    await service.claimServerWithCloudIfNotClaimed({ jwt: 'mobile-jwt' } as never)
    await settle()
    await service.claimServerWithCloudIfNotClaimed({ jwt: 'mobile-jwt' } as never)
    await settle()

    expect(mockedAuthAPI).toHaveBeenCalledTimes(1)
    expect(Logger.warn).toHaveBeenCalledWith(CLAIM_NEEDS_SERVER_SIGN_IN, 'Claim')
  })

  it('still tries a different token', async () => {
    const service = makeService()
    mockedAuthAPI.mockRejectedValue({ code: 'instance_mismatch' })

    await service.claimServerWithCloudIfNotClaimed({ jwt: 'mobile-jwt' } as never)
    await settle()
    mockedAuthAPI.mockResolvedValue({ claimId: 'claim-1', claimedAt: '2026-11-07T00:00:00.000Z' })
    await service.claimServerWithCloudIfNotClaimed({ jwt: 'server-sign-in-jwt' } as never)
    await settle()

    expect(mockedAuthAPI).toHaveBeenCalledTimes(2)
    expect(service.lastClaimAttempt?.ok).toBe(true)
  })

  it('keeps retrying a token the cloud refused for any other reason', async () => {
    const service = makeService()
    mockedAuthAPI.mockRejectedValue({ message: 'Something went wrong.' })

    await service.claimServerWithCloudIfNotClaimed({ jwt: 'owner-jwt' } as never)
    await settle()
    await service.claimServerWithCloudIfNotClaimed({ jwt: 'owner-jwt' } as never)
    await settle()

    expect(mockedAuthAPI).toHaveBeenCalledTimes(2)
  })
})
