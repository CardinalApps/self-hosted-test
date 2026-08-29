import { ServiceUnavailableException } from '@nestjs/common'

import { CardinalSSOStrategy } from './cardinal-sso.service'
import { CloudUserLookupError } from '../../user/cloud-user.service'
import { CloudInvitationError } from '../../invitation/cloud-invitation.service'
import { AUTH_ERROR_CODE } from '../types'
import { CardinalApp } from '../../../utils/apps'

// Only the cloud lookup matters here; login consults it before it touches anything else
function strategyThatFailsWith(error: Error): CardinalSSOStrategy {
  const cloudUserService = {
    getCardinalCloudUser: jest.fn().mockRejectedValue(error),
  }

  return new CardinalSSOStrategy(
    {} as never,
    {} as never,
    cloudUserService as never,
    {} as never,
    {} as never,
    {} as never,
  )
}

describe('CardinalSSOStrategy login', () => {
  it('reports an unreachable cloud as unavailable rather than as a rejected token', async () => {
    const strategy = strategyThatFailsWith(
      new CloudUserLookupError('The Cardinal cloud could not be reached.', false),
    )

    await expect(strategy.login(undefined, 'a-token', CardinalApp.MUSIC))
      .rejects.toBeInstanceOf(ServiceUnavailableException)

    await expect(strategy.login(undefined, 'a-token', CardinalApp.MUSIC))
      .rejects.toMatchObject({ response: { code: AUTH_ERROR_CODE.CLOUD_UNAVAILABLE } })
  })

  it('reports a token the cloud actually refused as a rejection', async () => {
    const strategy = strategyThatFailsWith(
      new CloudUserLookupError('This Cardinal account could not be verified.', true, 401),
    )

    await expect(strategy.login(undefined, 'a-token', CardinalApp.MUSIC))
      .rejects.toThrow('Cannot log into online account - SSO token rejected')
  })

  it('reports an unrecognized failure as a rejection', async () => {
    const strategy = strategyThatFailsWith(new Error('something else went wrong'))

    await expect(strategy.login(undefined, 'a-token', CardinalApp.MUSIC))
      .rejects.toThrow('Cannot log into online account - SSO token rejected')
  })
})

/*
 * Path 4: an account the server does not know, arriving at a server that has an owner and a free
 * seat. Everything before the claim is stubbed so each case is only about what the claim answered.
 */
function strategyForPath4(options: {
  claim?: jest.Mock,
  canJoin?: boolean,
  createdUser?: unknown,
}): CardinalSSOStrategy {
  return new CardinalSSOStrategy(
    {
      getUserByCardinalJWT: jest.fn().mockResolvedValue(null),
      createUser: jest.fn().mockResolvedValue(options.createdUser),
      cleanseUserObject: jest.fn((user) => user),
    } as never,
    {
      countSeatedUsers: jest.fn().mockResolvedValue(2),
      hasAvailableSeats: jest.fn().mockResolvedValue(true),
    } as never,
    {
      getCardinalCloudUser: jest.fn().mockResolvedValue({ userId: 'cloud-joiner' }),
    } as never,
    {
      createAccessToken: jest.fn().mockResolvedValue('access'),
      createRefreshToken: jest.fn().mockResolvedValue('refresh'),
    } as never,
    {
      get: jest.fn().mockResolvedValue(options.canJoin === false ? false : true),
    } as never,
    {
      claim: options.claim || jest.fn(),
    } as never,
  )
}

describe('CardinalSSOStrategy path 4', () => {
  it('refuses the join when the server is not accepting new Cardinal accounts', async () => {
    const claim = jest.fn()
    const strategy = strategyForPath4({ claim, canJoin: false })

    await expect(strategy.login(undefined, 'a-token', CardinalApp.MUSIC))
      .rejects.toThrow('not accepting new Cardinal accounts')

    expect(claim).not.toHaveBeenCalled()
  })

  it('hands the claim the joining account', async () => {
    const claim = jest.fn().mockResolvedValue({ role: 'newcomer' })
    const strategy = strategyForPath4({
      claim,
      createdUser: { userId: 'local-1', roles: [{ role: 'newcomer' }] },
    })

    await strategy.login(undefined, 'a-token', CardinalApp.MUSIC)

    expect(claim).toHaveBeenCalledWith('cloud-joiner')
  })

  it('reports an unreachable cloud as unavailable rather than as a missing invitation', async () => {
    const strategy = strategyForPath4({
      claim: jest.fn().mockRejectedValue(new CloudInvitationError('unreachable', false)),
    })

    await expect(strategy.login(undefined, 'a-token', CardinalApp.MUSIC))
      .rejects.toMatchObject({ response: { code: AUTH_ERROR_CODE.CLOUD_UNAVAILABLE } })
  })

  it('asks for an invitation when the cloud found none', async () => {
    const strategy = strategyForPath4({
      claim: jest.fn().mockRejectedValue(
        new CloudInvitationError('none', true, 404, 'no_valid_invitation'),
      ),
    })

    await expect(strategy.login(undefined, 'a-token', CardinalApp.MUSIC))
      .rejects.toThrow('An invitation is required to join this server.')
  })

  it('fails closed when the cloud refuses the claim with a code it does not recognize', async () => {
    const strategy = strategyForPath4({
      claim: jest.fn().mockRejectedValue(
        new CloudInvitationError('refused', true, 409, 'some_future_code'),
      ),
    })

    await expect(strategy.login(undefined, 'a-token', CardinalApp.MUSIC))
      .rejects.toThrow('User login denied, the invitation could not be claimed.')
  })

  it.each([
    ['owner'],
    ['not_a_real_role'],
    [undefined],
  ])('refuses the join when the invitation grants the role %s', async (role) => {
    const strategy = strategyForPath4({
      claim: jest.fn().mockResolvedValue({ role }),
    })

    await expect(strategy.login(undefined, 'a-token', CardinalApp.MUSIC))
      .rejects.toThrow('a role this server does not offer')
  })
})
