import {
  Injectable,
  CanActivate,
  ExecutionContext,
  UnauthorizedException,
} from '@nestjs/common'

import { AUTH_ERROR_CODE, SESSION_ORIGIN } from '../modules/auth/types'
import { AUTH_METHOD } from '../modules/user/pat/types'

/**
 * Ensures that the request object has a local user object and/or a cloud user
 * object. If they exist, then they have been validated and attached by the
 * middleware.
 */
@Injectable()
export class AuthGuard implements CanActivate {
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest()

    if (!request) {
      throw new Error('Could not get request context.')
    }

    const attachedUser = request?.user

    if (!attachedUser?.userId) {
      throw new UnauthorizedException()
    }

    // An offline user answers to this server alone
    if (!attachedUser.cardinalId) {
      return true
    }

    /* An online user is let through on the cached copy of their cloud account as readily as on a
       cloud token verified this request. The cache is what lets these accounts keep working on a
       LAN with no route to the internet, so only an account with neither is turned away.
       A personal access token counts for the same reason: it is issued by this server and
       revocable here, and a headless client has no browser session to get a cloud token from. */
    if (request?.cardinalUser || attachedUser.cachedCloudUser || request?.authMethod === AUTH_METHOD.PERSONAL_ACCESS_TOKEN) {
      return true
    }

    /* A session begun with a cloud OAuth access token was vouched for by the cloud when it began,
       and its refreshes are refused once the account loses its link. A native app holding one has
       no Cardinal sign-in token to send, and the account may have joined with no profile cached. */
    if (request?.sessionOrigin === SESSION_ORIGIN.CLOUD_TOKEN_EXCHANGE) {
      return true
    }

    throw new UnauthorizedException({
      code: AUTH_ERROR_CODE.CLOUD_TOKEN_REQUIRED,
      message: 'This account is linked to a Cardinal account, which must be signed in at least once.',
    })
  }
}
