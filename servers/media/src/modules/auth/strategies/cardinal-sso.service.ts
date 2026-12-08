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
import { LoginRefusal } from '../login-refusal'

/*
 * What one way of proving a Cardinal account brings to admission: which cloud account it is, its
 * cloud profile when the credential could fetch one, and how to find, claim the server for, or
 * create the local account with the credential it came with.
 */
type CloudAccountProof = {
  cardinalId: string,
  cloudUser: Record<string, unknown> | null,
  findLocalUser: () => Promise<User | null>,
  claimServer: () => Promise<User>,
  createLocalUser: (role: MediaServerRoleName) => Promise<User>,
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
      throw new LoginRefusal('Invalid JWT')
    }

    let user = await this.admit({
      cardinalId: cloudUser?.userId as string,
      cloudUser,
      findLocalUser: () => this.userService.getUserByCardinalJWT(cardinalSSOToken),
      claimServer: () => this.handleFirstCardinalUserLogin(cardinalSSOToken),
      createLocalUser: (role) => this.userService.createUser({
        dto: { role },
        secure: { cloudUser },
      }),
    }, app)

    // An account that joined through a cloud OAuth token has no profile cached, and its web sessions are refused until one is
    if (!user.cachedCloudUser) {
      user = await this.cloudUserService.cacheCloudUser(user, cloudUser)
    }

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
      cloudUser: null,
      findLocalUser: () => this.userService.getUserByCardinalId(cardinalId),
      claimServer: async () => {
        throw new LoginRefusal('This server has not been claimed yet. Its owner claims it by signing in to the Admin app with their Cardinal account.')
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

    // Every other path can take a seat, so each one checks and takes it while no other admission can
    return await this.seatsService.whileHoldingSeats(() => this.admitNewAccount(account, app))
  }

  private async admitNewAccount(account: CloudAccountProof, app: CardinalApp): Promise<User> {
    // Another sign-in of this same account may have created it while this one waited its turn
    const localUser = await account.findLocalUser()
    if (localUser) {
      this.throwIfFailedLoginRBAC(localUser, app)
      return localUser
    }

    if (account.cloudUser) {
      this.throwIfUnusableCloudAccount(account.cloudUser)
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
      throw new LoginRefusal('This server has no free seats for another Cardinal account. Ask its owner to free one up.')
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
    if (!await this.acceptsNewCloudAccounts()) {
      throw new LoginRefusal('This server isn\'t accepting new Cardinal accounts right now.')
    }

    const role = await this.claimInvitation(account.cardinalId)

    /**
     * Grant the user a seat by creating a local account for them.
     */
    const newUser = await this.createClaimedAccount(account, role)

    // If the new user's first login attempt in in an app that they don't have
    // access to, then their account will still be made but their session will
    // be denied
    this.throwIfFailedLoginRBAC(newUser, app)

    return newUser
  }

  /*
   * The claim has spent the invitation and the cloud cannot give it back, so everything that could
   * refuse this account ran before it. What is left is the write itself, which is a single short
   * transaction: the claim is not made inside it because on SQLite every query shares one
   * connection, and a transaction held open across a cloud call would take in, and could roll back,
   * the writes of every other request made meanwhile.
   */
  private async createClaimedAccount(account: CloudAccountProof, role: MediaServerRoleName): Promise<User> {
    try {
      return await account.createLocalUser(role)
    } catch (error) {
      Logger.error(
        `Cardinal account ${account.cardinalId} claimed an invitation for the role ${role}, but its local account could not be created, so the invitation is spent. Invite the account again. ${error?.stack ?? error}`,
        'Auth',
      )

      throw new LoginRefusal('Your invitation was used, but your account couldn\'t be created. Ask the owner for a new invitation.')
    }
  }

  // Only a setting that was never stored falls back to its default; one that cannot be read refuses
  private async acceptsNewCloudAccounts(): Promise<boolean> {
    try {
      return await this.settingsService.getStrict(CardinalApp.ADMIN, 'cloud_accounts_can_join') === true
    } catch (error) {
      Logger.error(`Could not read whether this server accepts new Cardinal accounts: ${error?.stack ?? error}`, 'Auth')
      return false
    }
  }

  private throwIfUnusableCloudAccount(cloudUser: Record<string, unknown>): void {
    try {
      this.cloudUserService.throwIfInvalidCardinalAccount(cloudUser)
    } catch (error) {
      throw new LoginRefusal(error.message)
    }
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
      throw new LoginRefusal('Your invitation grants a role this server doesn\'t offer. Ask the owner for a new invitation.')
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
        return new LoginRefusal('You need an invitation from this server\'s owner to join it.')
      }
    }

    Logger.error(`An invitation could not be claimed: ${error}`, 'Auth')

    return new LoginRefusal('Your invitation couldn\'t be used. Try again, or ask the owner for a new one.')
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

      throw new LoginRefusal('Cannot log into online account - SSO token rejected')
    }
  }

  /**
   * The first time a Cardinal user logs into this server make them the server owner.
   */
  private async handleFirstCardinalUserLogin(cardinalSSOToken): Promise<User> {
    const ownerAccount = await this.userService.getServerOwner()

    if (ownerAccount) {
      throw new LoginRefusal('This server is already owned by another Cardinal account')
    }

    // There is no owner, claim the server
    return await this.userService.createServerOwner(cardinalSSOToken)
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
      throw new LoginRefusal(`Login failed, could not determine which app the user is trying to log into, got: ${app}`)
    }
    if (hasCapability<MediaServerCapability>(
      APP_LOGIN_CAPABILITY?.[app],
      user.roles?.flatMap((role) => getMediaServerRole(role.role as MediaServerRoleName).capabilities),
    )) {
      return true
    } else {
      Logger.warn(`User ${user.userId} was refused ${app}: their role lacks the ${APP_LOGIN_CAPABILITY?.[app]} capability`, 'Auth')
      throw new LoginRefusal('Your account on this server isn\'t allowed to use this app. Ask the server\'s owner to change your role.')
    }
  }
}
