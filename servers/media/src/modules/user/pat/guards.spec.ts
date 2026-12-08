import { ForbiddenException, UnauthorizedException } from '@nestjs/common'

import { AuthGuard } from '../../../guards/auth.guard'
import { RefusePersonalAccessTokenGuard } from './refuse-personal-access-token.guard'
import { AUTH_METHOD, PAT_ERROR_CODE } from './types'

const contextFor = (request) => ({
  switchToHttp: () => ({ getRequest: () => request }),
}) as never

describe('AuthGuard and personal access tokens', () => {
  const guard = new AuthGuard()

  it('lets an offline user through, as before', async () => {
    await expect(guard.canActivate(contextFor({ user: { userId: 'u1' } }))).resolves.toBe(true)
  })

  it('lets a cloud-linked user through on a cached cloud user, as before', async () => {
    await expect(guard.canActivate(contextFor({
      user: { userId: 'u1', cardinalId: 'c1', cachedCloudUser: { subscription: 'free' } },
    }))).resolves.toBe(true)
  })

  it('lets a cloud-linked user through on a cloud token verified this request, as before', async () => {
    await expect(guard.canActivate(contextFor({
      user: { userId: 'u1', cardinalId: 'c1' },
      cardinalUser: { id: 'c1' },
    }))).resolves.toBe(true)
  })

  it('still turns away a cloud-linked user with neither', async () => {
    await expect(guard.canActivate(contextFor({
      user: { userId: 'u1', cardinalId: 'c1' },
    }))).rejects.toBeInstanceOf(UnauthorizedException)
  })

  it('lets a cloud-linked user through on a personal access token with no cloud credential at all', async () => {
    await expect(guard.canActivate(contextFor({
      user: { userId: 'u1', cardinalId: 'c1' },
      authMethod: AUTH_METHOD.PERSONAL_ACCESS_TOKEN,
    }))).resolves.toBe(true)
  })

  it('still requires an attached user even when the request claims a personal access token', async () => {
    await expect(guard.canActivate(contextFor({
      authMethod: AUTH_METHOD.PERSONAL_ACCESS_TOKEN,
    }))).rejects.toBeInstanceOf(UnauthorizedException)
  })
})

describe('RefusePersonalAccessTokenGuard', () => {
  const guard = new RefusePersonalAccessTokenGuard()

  it('lets an interactive JWT session through', () => {
    expect(guard.canActivate(contextFor({ user: { userId: 'u1' } }))).toBe(true)
  })

  it('refuses a request authenticated with a personal access token', () => {
    expect(() => guard.canActivate(contextFor({
      user: { userId: 'u1' },
      authMethod: AUTH_METHOD.PERSONAL_ACCESS_TOKEN,
    }))).toThrow(ForbiddenException)
  })

  it('refuses with a machine-readable code', () => {
    try {
      guard.canActivate(contextFor({
        user: { userId: 'u1' },
        authMethod: AUTH_METHOD.PERSONAL_ACCESS_TOKEN,
      }))
      throw new Error('should have thrown')
    } catch (error) {
      expect(error.getResponse()).toMatchObject({ code: PAT_ERROR_CODE.PAT_NOT_PERMITTED })
    }
  })
})
