import {
  Controller,
  Logger,
  ForbiddenException,
  HttpException,
  ServiceUnavailableException,
  UnauthorizedException,
  Post,
  Body,
  Req,
  Res,
} from '@nestjs/common'
import {
  ApiHeader,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger'
import { Request, Response } from 'express'

import { LoginDetails } from './dtos/LoginDetails.dto'
import { AuthService } from './auth.service'
import { TokenService } from './token.service'
import { UserService } from '../user/user.service'
import { CloudUserService, CloudUserLookupError } from '../user/cloud-user.service'
import { CorsService } from '../cors/cors.service'
import { AUTH_ERROR_CODE } from './types'
import { LoginRefusal } from './login-refusal'

import { LoginResponse } from './dtos/LoginResponse.dto'
import { StandardEndpoint } from '../../decorators/StandardEndpoint.decorator'
import { OriginApp } from '../../decorators/OriginApp'
import { CardinalApp } from '../../utils/apps'
import { envVar } from '../../utils/env'
import { getCardinalTolkienFromHeaders } from '../../utils/jwt'
import { REFRESH_COOKIE_PATH } from './refresh-cookie'
import { isCrossSiteRequest } from './cross-site'

const secureCookies = envVar('SECURE_COOKIES', false) as boolean

const REFRESH_COOKIE_BASE = {
  httpOnly: true,
  secure: secureCookies,
  sameSite: (secureCookies ? 'strict' : 'lax') as 'strict' | 'lax',
  path: REFRESH_COOKIE_PATH,
}

type SessionScope = 'local' | 'session' | 'memory'

const loginEndpointDescription =
`Logs the user into a client application that is hosted (bundled web app) or served by this server.

If logging into the Guest Account, no credentials are required. If logging into a Cardinal Account, a valid Cardinal SSO token is required.

The client app <strong>must</strong> set the <code>cardinal-app</code> header for this request.

Only the capability corresponding to the application that you are trying to log into will be validated.

A same-site login also receives the httpOnly refresh cookie. A cross-site login (a Cardinal-hosted app reaching this server through Remote Access, detected with <code>Sec-Fetch-Site</code> or the <code>Origin</code> header) receives no cookie, since the browser would never send it back; that session is kept alive by the Cardinal Account token instead, see <code>/auth/refresh</code>.`

const loginEndpointUnauthorizedDescription = 'Returns a 401 if there is an issue with the SSO token.'

const loginEndpointUnavailableDescription = `The Cardinal cloud could not be reached to verify the SSO token (code <code>${AUTH_ERROR_CODE.CLOUD_UNAVAILABLE}</code>).`

const refreshEndpointDescription =
`Issues a new short-lived access token.

<strong>Same-site callers</strong> (the bundled web apps, or any app served from one of this server's own hostnames) send the httpOnly refresh cookie that <code>/auth/login</code> set. The cookie is rotated on every refresh, and its lifetime follows the Admin app's Session timeout setting.

<strong>Cross-site callers</strong> (a Cardinal-hosted app reaching this server through Remote Access) have no cookie to send, so they send the <code>CardinalTolkien</code> header instead. When the Cardinal cloud vouches for that token and the cloud account is linked to an account on this server, a new access token is issued for the linked account and no cookie is set. That session lasts as long as the Cardinal Account's own session does; the Session timeout setting does not apply to it.

A cloud-linked account is validated against the cloud on every refresh, whichever credential it sent.`

/**
 * When logging in, users do not send the JWT in the Authorization header like
 * they do when they are actually logged in, so RBAC is done manually.
 */
@Controller()
@ApiTags('Authentication')
export class LoginController {
  constructor(
    private readonly authService: AuthService,
    private readonly tokenService: TokenService,
    private readonly userService: UserService,
    private readonly cloudUserService: CloudUserService,
    private readonly corsService: CorsService,
  ) {}

  /**
   * Logs a user into this server. Returns a short-lived access token in the
   * response body, and sets the instance's refresh tolkien httpOnly cookie for
   * callers whose browser will actually send it back.
   */
  @Post('/auth/login')
  @StandardEndpoint({
    auth: false,
    manualCapabilities: ['AdminApp.Login', 'MusicApp.Login', 'PhotosApp.Login', 'CinemaApp.Login'],
    manualCapabilitiesAreAllRequired: false,
    summary: 'Log into a Cardinal app.',
    description: loginEndpointDescription,
  })
  @ApiHeader({ name: 'cardinal-app', enum: CardinalApp })
  @ApiUnauthorizedResponse({ description: loginEndpointUnauthorizedDescription })
  @ApiServiceUnavailableResponse({ description: loginEndpointUnavailableDescription })
  async login(
    @Body() loginDetails: LoginDetails,
    @OriginApp() originApp,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<LoginResponse> {
    try {
      const loginResult = await this.authService.login({
        localUserId: loginDetails?.userId,
        localUsername: loginDetails?.username,
        localPassword: loginDetails?.password,
        ssoJWT: loginDetails?.cardinalJWT,
        app: originApp,
      })

      if (!loginResult) {
        throw new ForbiddenException('Login was not successful.')
      }

      if (!await this.isCrossSite(req)) {
        await this.setRefreshCookie(res, loginResult.refreshToken)
      }

      delete loginResult.refreshToken
      loginResult.scope = await this.getSessionScope()
      return loginResult
    } catch (error) {
      const refused = error instanceof HttpException || error instanceof LoginRefusal
      Logger.error(`Login error: ${refused ? error : error?.stack ?? error}`, 'Auth')

      // A refusal that already carries a status and a code knows more than a blanket 403 does
      if (error instanceof HttpException) {
        throw error
      }

      throw new ForbiddenException(error instanceof LoginRefusal ? error.message : 'Login was not successful.')
    }
  }

  /**
   * Issues a new short-lived access token. Same-site callers present the
   * httpOnly refresh cookie, which is rotated; cross-site callers present the
   * cloud token of a linked Cardinal account, and get no cookie.
   */
  @Post('/auth/refresh')
  @StandardEndpoint({
    auth: false,
    summary: 'Refresh the access token using the httpOnly cookie, or a linked Cardinal Account token from another site.',
    description: refreshEndpointDescription,
    cloudUserHeader: true,
    errors: {
      401: [
        `A cloud-linked account sent no cloud token, or one the cloud no longer accepts (code <code>${AUTH_ERROR_CODE.CLOUD_TOKEN_REQUIRED}</code>). The local session is unaffected: sign back into the Cardinal account and retry`,
        'A cross-site caller sent a cloud token whose Cardinal account is not linked to an account on this server (no code)',
      ],
    },
  })
  @ApiServiceUnavailableResponse({ description: `The Cardinal cloud could not be reached to verify a cloud-linked account (code <code>${AUTH_ERROR_CODE.CLOUD_UNAVAILABLE}</code>). Nothing about the session has changed.` })
  async refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ JWT: string, scope: SessionScope }> {
    const cookieName = await this.tokenService.getRefreshCookieName()
    const refreshToken = req.cookies?.[cookieName]
    const verification = refreshToken ? this.tokenService.verifyRefreshToken(refreshToken) : undefined

    /*
     * A cross-site caller's own cookie never arrives, so the cloud token is the only credential it
     * can present. A foreign cookie counts as none: it is another server's, written into the jar
     * slot this one reads. Same-site callers are held to the cookie, or the Session timeout would
     * stop meaning anything for a cloud account whose cloud token outlives the cookie.
     */
    if ((!verification || verification.outcome === 'foreign') && await this.isCrossSite(req)) {
      return this.refreshFromCloudToken(req)
    }

    if (!refreshToken) {
      throw new UnauthorizedException('No refresh token')
    }

    if (verification.outcome !== 'valid') {
      /*
       * Only a tolkien this server signed proves the cookie is this server's to clear. Clearing on a
       * foreign signature is what let two servers on one host destroy each other's sessions.
       */
      if (verification.outcome !== 'foreign') {
        res.clearCookie(cookieName, { path: REFRESH_COOKIE_PATH })
      }

      throw new UnauthorizedException('Invalid or expired refresh token')
    }

    const payload = verification.payload
    const user = await this.userService.get(payload.uid)

    if (!user) {
      throw new UnauthorizedException('User not found')
    }

    // Validate status of the cloud account
    if (user.cardinalId) {
      await this.validateCloudAccount(req)
    }

    const newAccessToken = await this.tokenService.createAccessToken(payload.uid)

    if (!newAccessToken) {
      throw new UnauthorizedException('Could not create new access token')
    }

    const newRefreshToken = await this.tokenService.createRefreshToken(payload.uid)
    await this.setRefreshCookie(res, newRefreshToken)

    return { JWT: newAccessToken, scope: await this.getSessionScope() }
  }

  /*
   * The cookieless refresh. The cloud token is the whole identity here, so it is judged the same
   * way a cloud-linked cookie session's cloud half is, and the account it names has to be linked
   * to one of ours. A cloud account with no link here is refused without the cloud token code:
   * the credential itself is fine, and the client would otherwise drop the Cardinal sign-in over it.
   */
  private async refreshFromCloudToken(req: Request): Promise<{ JWT: string, scope: SessionScope }> {
    const cloudUser = await this.validateCloudAccount(req)
    const user = await this.userService.getUserByCardinalId(cloudUser.userId as string)

    if (!user) {
      throw new UnauthorizedException('This Cardinal account is not linked to an account on this server.')
    }

    const newAccessToken = await this.tokenService.createAccessToken(user.userId)

    if (!newAccessToken) {
      throw new UnauthorizedException('Could not create new access token')
    }

    return { JWT: newAccessToken, scope: await this.getSessionScope() }
  }

  /*
   * Judges the cloud half of a cloud-linked session and returns the cloud user it vouched for.
   * Every answer here is coded, because the client holds two credentials and only ever sees one
   * status line: an uncoded 401 costs it the local session too, and an outage dressed up as a 401
   * costs the user both for nothing.
   */
  private async validateCloudAccount(req: Request): Promise<Record<string, unknown>> {
    const cloudJWT = getCardinalTolkienFromHeaders(req.headers)

    if (!cloudJWT) {
      throw new UnauthorizedException({
        code: AUTH_ERROR_CODE.CLOUD_TOKEN_REQUIRED,
        message: 'This account is linked to a Cardinal account, so a cloud token must be sent.',
      })
    }

    try {
      const cloudUser = await this.cloudUserService.getCardinalCloudUser(cloudJWT)
      this.cloudUserService.throwIfInvalidCardinalAccount(cloudUser)
      return cloudUser
    } catch (error) {
      if (error instanceof CloudUserLookupError && !error.cloudAnswered) {
        Logger.warn(`Could not verify a cloud account while refreshing: ${error.message}`, 'Auth')
        throw new ServiceUnavailableException({
          code: AUTH_ERROR_CODE.CLOUD_UNAVAILABLE,
          message: 'The Cardinal cloud could not be reached. Your session has been left alone.',
        })
      }

      throw new UnauthorizedException({
        code: AUTH_ERROR_CODE.CLOUD_TOKEN_REQUIRED,
        message: error?.message || 'This Cardinal account could not be verified.',
      })
    }
  }

  // Whether the caller is a page on another site, whose browser will never send this server's cookie
  private async isCrossSite(req: Request): Promise<boolean> {
    return isCrossSiteRequest(req.headers, await this.corsService.getOwnHostnames())
  }

  private async setRefreshCookie(res: Response, refreshToken: string): Promise<void> {
    const cookieName = await this.tokenService.getRefreshCookieName()
    const maxAge = await this.tokenService.getRefreshCookieMaxAge()
    const cookieOptions = maxAge !== null ? { ...REFRESH_COOKIE_BASE, maxAge } : REFRESH_COOKIE_BASE
    res.cookie(cookieName, refreshToken, cookieOptions)
  }

  // Where the client should keep the access token, from the Session timeout setting
  private async getSessionScope(): Promise<SessionScope> {
    const sessionTimeout = await this.tokenService.getSessionTimeout()
    return (sessionTimeout === 'session' || sessionTimeout === 'memory') ? sessionTimeout : 'local'
  }

  /**
   * Clears the httpOnly refresh token cookie, ending the long-lived session.
   */
  @Post('/auth/logout')
  @StandardEndpoint({
    auth: false,
    summary: 'Clear the refresh token cookie.',
  })
  async logout(@Res({ passthrough: true }) res: Response): Promise<{ success: true }> {
    const cookieName = await this.tokenService.getRefreshCookieName()
    res.clearCookie(cookieName, { path: REFRESH_COOKIE_PATH })

    return { success: true }
  }
}
