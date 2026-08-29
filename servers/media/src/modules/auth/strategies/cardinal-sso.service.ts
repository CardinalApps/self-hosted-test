import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common'
import { getMediaServerRole, hasCapability, MediaServerCapability, MediaServerRoleName } from '@cardinalapps/access-control/dist/cjs'

import { UserService } from '../../user/user.service'
import { CloudUserService, CloudUserLookupError } from '../../user/cloud-user.service'
import { SeatsService } from '../../user/seats.service'
import { SettingsService } from '../../settings/settings.service'
import { CLOUD_INVITATION_CODE, CloudInvitationError, CloudInvitationService } from '../../invitation/cloud-invitation.service'

import { LoginResponse } from '../dtos/LoginResponse.dto'
import { TokenService } from '../token.service'
import { User } from '../../user/user.entity'
import { CardinalApp } from '../../../utils/apps'

import { APP_LOGIN_CAPABILITY, AUTH_ERROR_CODE } from '../types'

/**
 * Logs a user into their media server using a Cardinal cloud account.
 */
@Injectable()
export class CardinalSSOStrategy {
  constructor(
    private readonly userService: UserService,
    private readonly seatsService: SeatsService,
    private readonly cloudUserService: CloudUserService,
    private readonly tokenService: TokenService,
    private readonly settingsService: SettingsService,
    private readonly cloudInvitationService: CloudInvitationService,
  ) {}

  /**
   * Cardinal cloud accounts are the primary mechanism for authentication. This
   * login method can trigger several side effects, including sending emails and
   * claiming ownership of the server.
   */
  async login(localUserId: string, cardinalSSOToken, app: CardinalApp): Promise<LoginResponse> {
    const cloudUser = await this.validateJWT(cardinalSSOToken)

    if (!cloudUser) {
      throw new Error('Invalid JWT')
    }

    /**
     * Path 1:
     * 
     *    - Main path, the SSO JWT matches an existing user. Log into their
     *      local account.
     */
    const localUser = await this.userService.getUserByCardinalJWT(cardinalSSOToken)
    if (localUser) {
      this.throwIfFailedLoginRBAC(localUser, app)
      return await this.loginSuccess(localUser, cardinalSSOToken)
    }

    /**
     * Path 2: 
     * 
     *    - The SSO JWT didn't match a user.
     * 
     * Check if there are any seated users. If there are none, handle the first
     * login.
     */
    const numSeatedUsers = await this.seatsService.countSeatedUsers()
    if (numSeatedUsers === 0) {
      return await this.handleFirstCardinalUserLogin(cardinalSSOToken)
    }

    /**
     * Path 3:
     * 
     *    - The SSO JWT didn't match a user.
     *    - We have >=1 seated users in the database.
     * 
     * Check if a seat is available, and do not proceed if server is full.
     */
    if (!await this.seatsService.hasAvailableSeats()) {
      throw new Error('User login denied, no seats available.')
    }

    /**
     * Path 4:
     * 
     *    - The SSO JWT didn't match a user.
     *    - We have >=1 seated users in the database.
     *    - At least 1 seat is available.
     * 
     * Joining is what the server setting governs, and an invitation held by
     * Cardinal's cloud is what grants it. The role comes from the invitation.
     */
    if (await this.settingsService.get(CardinalApp.ADMIN, 'cloud_accounts_can_join') === false) {
      throw new Error('User login denied, this server is not accepting new Cardinal accounts.')
    }

    const role = await this.claimInvitation(cloudUser?.userId as string)

    /**
     * Grant the user a seat by creating a local account for them.
     */
    return await this.handleNewCardinalUser(cardinalSSOToken, app, role)
  }

  /*
   * Burns this user's invitation and returns the role it grants. A role the cloud names but this
   * server does not offer, or offers only to itself, ends the login: silently substituting one
   * would hand somebody a level of access nobody chose for them.
   */
  private async claimInvitation(cloudUserId: string): Promise<MediaServerRoleName> {
    let claimed: { role: string }

    try {
      claimed = await this.cloudInvitationService.claim(cloudUserId)
    } catch (error) {
      throw this.invitationRefusal(error)
    }

    const role = getMediaServerRole(claimed?.role as MediaServerRoleName)

    if (!role?.assignable) {
      throw new Error('User login denied, the invitation grants a role this server does not offer.')
    }

    return role.name as MediaServerRoleName
  }

  /*
   * Turns a refused claim into this server's own refusal. An unreachable cloud cannot vouch for
   * anyone, so it denies entry rather than granting it, but it says so in the coded way an outage
   * is said everywhere else so the client does not read it as a rejected account.
   */
  private invitationRefusal(error: unknown): Error {
    if (error instanceof CloudInvitationError && !error.cloudAnswered) {
      Logger.warn(`Could not reach the cloud to claim an invitation: ${error.message}`, 'Auth')

      return new ServiceUnavailableException({
        code: AUTH_ERROR_CODE.CLOUD_UNAVAILABLE,
        message: 'The Cardinal cloud could not be reached.',
      })
    }

    if (error instanceof CloudInvitationError) {
      if (error.code === CLOUD_INVITATION_CODE.NO_VALID_INVITATION || error.status === 404) {
        return new Error('An invitation is required to join this server.')
      }
    }

    Logger.error(`An invitation could not be claimed: ${error}`, 'Auth')

    return new Error('User login denied, the invitation could not be claimed.')
  }

  /*
   * Send the Cardinal JWT back to the cloud servers to check its authenticity. An outage is not a
   * verdict on the token: reporting one as a rejection sends the user off to re-authenticate
   * against a cloud that never refused them, and hides the fault on the server that could not call.
   */
  private async validateJWT(cardinalSSOJWT): Promise<Record<string, unknown>> {
    try {
      return await this.cloudUserService.getCardinalCloudUser(cardinalSSOJWT)
    } catch (error) {
      if (error instanceof CloudUserLookupError && !error.cloudAnswered) {
        Logger.warn(`Could not reach the cloud to verify a login: ${error.message}`, 'Auth')

        throw new ServiceUnavailableException({
          code: AUTH_ERROR_CODE.CLOUD_UNAVAILABLE,
          message: 'The Cardinal cloud could not be reached.',
        })
      }

      throw new Error('Cannot log into online account - SSO token rejected')
    }
  }

  /**
   * The first time a Cardinal user logs into this server make them the server owner.
   */
  private async handleFirstCardinalUserLogin(cardinalSSOToken): Promise<LoginResponse> {
    const ownerAccount = await this.userService.getServerOwner()

    if (ownerAccount) {
      throw new Error('This server is already owned by another Cardinal account')
    }

    // There is no owner, claim the server
    const newOwnerAccount = await this.userService.createServerOwner(cardinalSSOToken)

    if (!newOwnerAccount) {
      throw new Error('Failed to create server owner account.')
    }

    return await this.loginSuccess(newOwnerAccount, cardinalSSOToken)
  }

  /**
   * When a new Cardinal user is logging in for the first time, create a local
   * user for them.
   */
  private async handleNewCardinalUser(cardinalSSOToken, app: CardinalApp, role: MediaServerRoleName): Promise<LoginResponse> {
    const newUser = await this.userService.createUser({
      dto: {
        cardinalJWT: cardinalSSOToken,
        role,
      },
    })

    // If the new user's first login attempt in in an app that they don't have
    // access to, then their account will still be made but their session will
    // be denied
    this.throwIfFailedLoginRBAC(newUser, app)

    return await this.loginSuccess(newUser, cardinalSSOToken)
  }

  /**
   * Creates the login success object.
   */
  private async loginSuccess(user: User, cloudJWT: string): Promise<LoginResponse> {
    const accessToken = await this.tokenService.createAccessToken(user.userId)
    return {
      JWT: accessToken,
      refreshToken: await this.tokenService.createRefreshToken(user.userId),
      user: this.userService.cleanseUserObject(user),
      cloudJWT: cloudJWT,
      cloudUser: user.cachedCloudUser,
    }
  }

  /**
   * Throws an error if the user does not have the login capability for the app.
   */
  private throwIfFailedLoginRBAC(user: User, app: CardinalApp): boolean {
    if (!user || !app) {
      throw new Error(`Login failed, could not determine which app the user is trying to log into, got: ${app}`)
    }
    if (hasCapability<MediaServerCapability>(
      APP_LOGIN_CAPABILITY?.[app],
      user.roles?.flatMap((role) => getMediaServerRole(role.role as MediaServerRoleName).capabilities),
    )) {
      return true
    } else {
      throw new Error(`Login failed, user does not have the ${APP_LOGIN_CAPABILITY?.[app]} capability`)
    }
  }
}
