import { Logger, ServiceUnavailableException } from '@nestjs/common'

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
  canJoin?: boolean | jest.Mock,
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
      whileHoldingSeats: jest.fn((work) => work()),
    } as never,
    {
      getCardinalCloudUser: jest.fn().mockResolvedValue({ userId: 'cloud-joiner' }),
      throwIfInvalidCardinalAccount: jest.fn(),
      cacheCloudUser: jest.fn(async (user, cloudUser) => ({ ...user, cachedCloudUser: cloudUser })),
    } as never,
    {
      createAccessToken: jest.fn().mockResolvedValue('access'),
      createRefreshToken: jest.fn().mockResolvedValue('refresh'),
    } as never,
    {
      getStrict: typeof options.canJoin === 'function'
        ? options.canJoin
        : jest.fn().mockResolvedValue(options.canJoin !== false),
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
      .rejects.toThrow('This server isn\'t accepting new Cardinal accounts right now.')

    expect(claim).not.toHaveBeenCalled()
  })

  it('refuses the join when it cannot read whether the server accepts new Cardinal accounts', async () => {
    const claim = jest.fn()
    const strategy = strategyForPath4({ claim, canJoin: jest.fn().mockRejectedValue(new Error('SQLITE_BUSY')) })

    await expect(strategy.login(undefined, 'a-token', CardinalApp.MUSIC))
      .rejects.toThrow('This server isn\'t accepting new Cardinal accounts right now.')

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
      .rejects.toThrow('You need an invitation from this server\'s owner to join it.')
  })

  it('fails closed when the cloud refuses the claim with a code it does not recognize', async () => {
    const strategy = strategyForPath4({
      claim: jest.fn().mockRejectedValue(
        new CloudInvitationError('refused', true, 409, 'some_future_code'),
      ),
    })

    await expect(strategy.login(undefined, 'a-token', CardinalApp.MUSIC))
      .rejects.toThrow('Your invitation couldn\'t be used. Try again, or ask the owner for a new one.')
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
      .rejects.toThrow('Your invitation grants a role this server doesn\'t offer. Ask the owner for a new invitation.')
  })
})

/*
 * A Cardinal account that proved itself with a cloud OAuth access token rather than a Cardinal
 * sign-in token. The token carries the cloud account ID and nothing else, so nothing here may ask
 * the cloud for the account's profile.
 */
function strategyForCloudAccount(options: {
  existingUser?: unknown,
  seated?: number,
  claim?: jest.Mock,
  createdUser?: unknown,
}) {
  const userService = {
    getUserByCardinalId: jest.fn().mockResolvedValue(options.existingUser ?? null),
    createUser: jest.fn().mockResolvedValue(options.createdUser),
    createServerOwner: jest.fn(),
  }
  const cloudUserService = { getCardinalCloudUser: jest.fn() }
  const claim = options.claim || jest.fn().mockResolvedValue({ role: 'cinema_user' })

  const strategy = new CardinalSSOStrategy(
    userService as never,
    {
      countSeatedUsers: jest.fn().mockResolvedValue(options.seated ?? 2),
      hasAvailableSeats: jest.fn().mockResolvedValue(true),
      whileHoldingSeats: jest.fn((work) => work()),
    } as never,
    cloudUserService as never,
    {} as never,
    { getStrict: jest.fn().mockResolvedValue(true) } as never,
    { claim } as never,
  )

  return { strategy, userService, cloudUserService, claim }
}

describe('CardinalSSOStrategy admitting a cloud account by its ID', () => {
  const CLOUD_ID = '5a3f6c1e-0d2b-4c8e-9f7a-1b2c3d4e5f60'

  it('admits the local account already linked to it', async () => {
    const linked = { userId: 'local-1', cardinalId: CLOUD_ID, roles: [{ role: 'cinema_user' }] }
    const { strategy, claim } = strategyForCloudAccount({ existingUser: linked })

    await expect(strategy.admitCloudAccount(CLOUD_ID, CardinalApp.CINEMA)).resolves.toBe(linked)

    expect(claim).not.toHaveBeenCalled()
  })

  it('refuses a linked account whose role cannot use the app', async () => {
    const linked = { userId: 'local-1', cardinalId: CLOUD_ID, roles: [{ role: 'music_user' }] }
    const { strategy } = strategyForCloudAccount({ existingUser: linked })
    const warn = jest.spyOn(Logger, 'warn').mockImplementation(() => undefined)

    try {
      const refusal = strategy.admitCloudAccount(CLOUD_ID, CardinalApp.CINEMA)

      await expect(refusal).rejects.toThrow('Your account on this server isn\'t allowed to use this app. Ask the server\'s owner to change your role.')
      await expect(refusal).rejects.not.toThrow('CinemaApp.Login')
      expect(warn.mock.calls.some(([message]) => String(message).includes('CinemaApp.Login'))).toBe(true)
    } finally {
      warn.mockRestore()
    }
  })

  // Claiming needs the account's Cardinal sign-in token: the cloud claim and the owner's plan come from it
  it('will not make the first account the owner of an unclaimed server', async () => {
    const { strategy, userService } = strategyForCloudAccount({ seated: 0 })

    await expect(strategy.admitCloudAccount(CLOUD_ID, CardinalApp.CINEMA))
      .rejects.toThrow('has not been claimed')

    expect(userService.createServerOwner).not.toHaveBeenCalled()
    expect(userService.createUser).not.toHaveBeenCalled()
  })

  it('creates a joining account from its cloud account ID and the role its invitation grants', async () => {
    const created = { userId: 'local-2', cardinalId: CLOUD_ID, roles: [{ role: 'cinema_user' }] }
    const { strategy, userService, cloudUserService, claim } = strategyForCloudAccount({ createdUser: created })

    await expect(strategy.admitCloudAccount(CLOUD_ID, CardinalApp.CINEMA)).resolves.toBe(created)

    expect(claim).toHaveBeenCalledWith(CLOUD_ID)
    expect(userService.createUser).toHaveBeenCalledWith({
      dto: { role: 'cinema_user' },
      secure: { cardinalId: CLOUD_ID },
    })
    expect(cloudUserService.getCardinalCloudUser).not.toHaveBeenCalled()
  })
})
