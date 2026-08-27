import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
} from '@nestjs/common'

import { AUTH_METHOD, PAT_ERROR_CODE } from './types'

/**
 * Bars headless credentials from an endpoint. A token must not be able to mint
 * or revoke tokens, so managing them stays with an interactive session.
 */
@Injectable()
export class RefusePersonalAccessTokenGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest()

    if (request?.authMethod === AUTH_METHOD.PERSONAL_ACCESS_TOKEN) {
      throw new ForbiddenException({
        code: PAT_ERROR_CODE.PAT_NOT_PERMITTED,
        message: 'Personal access tokens cannot manage personal access tokens. Sign in to do this.',
      })
    }

    return true
  }
}
