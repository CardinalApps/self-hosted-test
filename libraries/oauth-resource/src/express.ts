// Express (and plain Node) middleware. Typed against node:http, so the library needs no Express dependency.

import type { IncomingMessage, ServerResponse } from 'node:http'

import { authenticate, checkScopes, writeRefusal, type ChallengeOptions, type Refusal } from './http'
import type { AccessTokenPrincipal, AccessTokenVerifier } from './verifier'

export interface OAuthRequest extends IncomingMessage {
  oauth: AccessTokenPrincipal
}

export type RefusalWriter = (refusal: Refusal, res: ServerResponse, req: IncomingMessage) => void

export interface BearerAuthOptions extends ChallengeOptions {
  // Writes the refusal instead of the default `{ error, error_description }` JSON body.
  onRefusal?: RefusalWriter
}

type Middleware = (req: IncomingMessage, res: ServerResponse, next: (err?: unknown) => void) => void

// Verifies the bearer token, checks the scopes, and puts the principal on `req.oauth`.
export function bearerAuth(verifier: AccessTokenVerifier, options: BearerAuthOptions = {}): Middleware {
  const refuse = options.onRefusal ?? writeRefusal
  return (req, res, next) => {
    authenticate(verifier, req.headers.authorization, options).then((result) => {
      if (result.refusal) {
        refuse(result.refusal, res, req)
        return
      }
      ;(req as OAuthRequest).oauth = result.principal
      next()
    }, next)
  }
}

// A scope check for a route behind a bearerAuth that is shared by several routes.
export function requireScopes(scopes: readonly string[], options: Omit<BearerAuthOptions, 'scopes' | 'anyScope'> = {}): Middleware {
  return scopeGuard({ ...options, scopes })
}

export function requireAnyScope(anyScope: readonly string[], options: Omit<BearerAuthOptions, 'scopes' | 'anyScope'> = {}): Middleware {
  return scopeGuard({ ...options, anyScope })
}

function scopeGuard(options: BearerAuthOptions): Middleware {
  const refuse = options.onRefusal ?? writeRefusal
  return (req, res, next) => {
    const principal = (req as Partial<OAuthRequest>).oauth
    if (!principal) {
      next(new Error('a scope check ran before bearerAuth'))
      return
    }
    const refusal = checkScopes(principal, options)
    if (refusal) {
      refuse(refusal, res, req)
      return
    }
    next()
  }
}
