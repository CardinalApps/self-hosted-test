import { ServiceUnavailableException } from '@nestjs/common'

import { CardinalSSOStrategy } from './cardinal-sso.service'
import { CloudUserLookupError } from '../../user/cloud-user.service'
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
