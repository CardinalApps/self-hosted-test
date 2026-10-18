/*
 * A Nest guard without a Nest dependency: the object fits `CanActivate`. A refusal is thrown as an
 * OAuthRefusalError, which an exception filter writes with writeRefusal, because a guard that only
 * returns false gets Nest's generic 403 instead of the RFC 6750 answer.
 */

import { authenticate, type ChallengeOptions, type Refusal } from './http'
import type { AccessTokenPrincipal, AccessTokenVerifier } from './verifier'

export class OAuthRefusalError extends Error {
  constructor(readonly refusal: Refusal) {
    super(refusal.description)
    this.name = 'OAuthRefusalError'
  }
}

export interface HttpExecutionContextLike {
  switchToHttp(): { getRequest(): unknown }
}

interface RequestLike {
  headers: { authorization?: string | string[] }
  oauth?: AccessTokenPrincipal
}

export function createBearerGuard(verifier: AccessTokenVerifier, options: ChallengeOptions = {}) {
  return {
    async canActivate(context: HttpExecutionContextLike): Promise<boolean> {
      const req = context.switchToHttp().getRequest() as RequestLike
      const result = await authenticate(verifier, req.headers.authorization, options)
      if (result.refusal) throw new OAuthRefusalError(result.refusal)
      req.oauth = result.principal
      return true
    },
  }
}
