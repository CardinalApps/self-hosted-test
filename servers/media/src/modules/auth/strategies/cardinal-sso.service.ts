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

/*
 * What one way of proving a Cardinal account brings to admission: which cloud account it is, and how
 * to find, claim the server for, or create the local account with the credential it came with.
 */
type CloudAccountProof = {
  cardinalId: string,
  findLocalUser: () => Promise<User | null>,
  claimServer: () => Promise<User>,
  createLocalUser: (role: MediaServerRoleName) => Promise<User | null>,
}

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

    const user = await this.admit({
      cardinalId: cloudUser?.userId as string,
      findLocalUser: () => this.userService.getUserByCardinalJWT(cardinalSSOToken),
      claimServer: () => this.handleFirstCardinalUserLogin(cardinalSSOToken),
      createLocalUser: (role) => this.userService.createUser({
        dto: {
          cardinalJWT: cardinalSSOToken,
          role,
        },
      }),
    }, app)

    return await this.loginSuccess(user, cardinalSSOToken)
  }

  /**
   * Admits a Cardinal account that a cloud OAuth access token vouched for, by
   * its cloud account ID alone, on the same paths as a Cardinal sign-in.
   *
   * It never claims an unclaimed server. The cloud claim and the owner's plan
   * (which sets the server's seats) both come from the Cardinal sign-in token,
   * which an OAuth client does not hold. A joining account is created without a
   * cached cloud profile for the same reason; its next Cardinal sign-in fills it.
   */
  async admitCloudAccount(cardinalId: string, app: CardinalApp): Promise<User> {
    return await this.admit({
      cardinalId,
      findLocalUser: () => this.userService.getUserByCardinalId(cardinalId),
      claimServer: async () => {
        throw new Error('This server has not been claimed yet. Its owner claims it by signing in to the Admin app with their Cardinal account.')
      },
      createLocalUser: (role) => this.userService.createUser({
        dto: { role },
        secure: { cardinalId },
      }),
    }, app)
  }

  /**
   * Decides whether a Cardinal account gets into this server, and with which
   * local account, whichever credential proved the account.
   */
  private async admit(account: CloudAccountProof, app: CardinalApp): Promise<User> {
    /**
     * Path 1:
     * 
     *    - Main path, the account matches an existing user. Log into their
     *      local account.
     */
    const localUser = await account.findLocalUser()
    if (localUser) {
      this.throwIfFailedLoginRBAC(localUser, app)
      return localUser
    }

    /**
     * Path 2: 
     * 
     *    - The account didn't match a user.
     * 
     * Check if there are any seated users. If there are none, handle the first
     * login.
     */
    const numSeatedUsers = await this.seatsService.countSeatedUsers()
    if (numSeatedUsers === 0) {
      return await account.claimServer()
    }

    /**
     * Path 3:
     * 
     *    - The account didn't match a user.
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
     *    - The account didn't match a user.
     *    - We have >=1 seated users in the database.
     *    - At least 1 seat is available.
     * 
     * Joining is what the server setting governs, and an invitation held by
     * Cardinal's cloud is what grants it. The role comes from the invitation.
     */
    if (await this.settingsService.get(CardinalApp.ADMIN, 'cloud_accounts_can_join') === false) {
      throw new Error('User login denied, this server is not accepting new Cardinal accounts.')
    }

    const role = await this.claimInvitation(account.cardinalId)

    /**
     * Grant the user a seat by creating a local account for them.
     */
    const newUser = await account.createLocalUser(role)

    // If the new user's first login attempt in in an app that they don't have
    // access to, then their account will still be made but their session will
    // be denied
    this.throwIfFailedLoginRBAC(newUser, app)

    return newUser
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
  private async handleFirstCardinalUserLogin(cardinalSSOToken): Promise<User> {
    const ownerAccount = await this.userService.getServerOwner()

    if (ownerAccount) {
      throw new Error('This server is already owned by another Cardinal account')
    }

    // There is no owner, claim the server
    const newOwnerAccount = await this.userService.createServerOwner(cardinalSSOToken)

    if (!newOwnerAccount) {
      throw new Error('Failed to create server owner account.')
    }

    return newOwnerAccount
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
