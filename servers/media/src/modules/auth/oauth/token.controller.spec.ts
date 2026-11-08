import { TokenController } from './token.controller'
import { OAuthTokenError } from './types'

const makeController = () => {
  const tokenExchangeService = { revoke: jest.fn().mockResolvedValue(undefined) }
  return { controller: new TokenController(tokenExchangeService as never), tokenExchangeService }
}

describe('TokenController.revoke', () => {
  it('ends the session of the refresh token sent', async () => {
    const { controller, tokenExchangeService } = makeController()

    await controller.revoke({ token: 'cms_rt_old', token_type_hint: 'refresh_token' })

    expect(tokenExchangeService.revoke).toHaveBeenCalledWith('cms_rt_old')
  })

  it('answers invalid_request when the token is sent twice', async () => {
    const { controller, tokenExchangeService } = makeController()

    await expect(controller.revoke({ token: ['a', 'b'] as never })).rejects.toBeInstanceOf(OAuthTokenError)
    expect(tokenExchangeService.revoke).not.toHaveBeenCalled()
  })

  it('answers invalid_request when no token is sent', async () => {
    const { controller, tokenExchangeService } = makeController()

    await expect(controller.revoke({})).rejects.toBeInstanceOf(OAuthTokenError)
    expect(tokenExchangeService.revoke).not.toHaveBeenCalled()
  })
})
