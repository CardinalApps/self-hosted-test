// Framework-agnostic RFC 6750 bearer authentication: reading the header, checking scopes, and refusing.

import { AccessTokenError, type InvalidTokenCode } from './errors'
import { hasAnyScope, hasScopes } from './scopes'
import type { AccessTokenPrincipal, AccessTokenVerifier } from './verifier'

export type RefusalError = 'invalid_request' | 'invalid_token' | 'insufficient_scope' | 'temporarily_unavailable'

export interface Refusal {
  status: 400 | 401 | 403 | 503
  error: RefusalError
  description: string
  headers: Record<string, string>
}

export interface ScopeRequirement {
  // Every one of these.
  scopes?: readonly string[]
  // At least one of these. The first is named in the challenge, so list the least privileged first.
  anyScope?: readonly string[]
}

export interface ChallengeOptions extends ScopeRequirement {
  realm?: string
}

export type AuthenticationResult = { principal: AccessTokenPrincipal; refusal?: undefined } | { refusal: Refusal; principal?: undefined }

// The parts of a Node response a refusal is written with. Express and Nest's Express adapter both fit.
export interface ResponseLike {
  statusCode: number
  setHeader(name: string, value: string): unknown
  end(body: string): unknown
}

const RETRY_AFTER_SEC = '5'
const BEARER_TOKEN = /^[A-Za-z0-9\-._~+/]+=*$/

const DESCRIPTIONS: Record<InvalidTokenCode, string> = {
  malformed: 'The access token is not a well-formed JWT.',
  signature: 'The access token signature is invalid.',
  algorithm: 'The access token must be signed with RS256.',
  type: 'The token is not an OAuth access token (typ at+jwt).',
  issuer: 'The access token was issued by an untrusted issuer.',
  audience: 'The access token is not for this resource.',
  expired: 'The access token expired.',
  not_yet_valid: 'The access token is not valid yet.',
  issued_in_future: 'The access token was issued in the future.',
  missing_claim: 'The access token is missing a required claim.',
  unknown_key: 'The access token was signed with an unknown key.',
}

// Reads the token from the Authorization header only, never from the query or the body.
export function readBearerToken(
  authorization: string | string[] | undefined,
): { token: string } | { missing: true } | { malformed: true } {
  if (Array.isArray(authorization)) return { malformed: true }
  if (typeof authorization !== 'string' || authorization.trim() === '') return { missing: true }

  const [scheme, ...rest] = authorization.trim().split(' ')
  if (scheme.toLowerCase() !== 'bearer') return { missing: true }
  const credentials = rest.filter((part) => part !== '')
  if (credentials.length !== 1 || !BEARER_TOKEN.test(credentials[0])) return { malformed: true }
  return { token: credentials[0] }
}

export async function authenticate(
  verifier: AccessTokenVerifier,
  authorization: string | string[] | undefined,
  options: ChallengeOptions = {},
): Promise<AuthenticationResult> {
  const read = readBearerToken(authorization)
  if ('missing' in read) {
    return { refusal: refusal(401, 'invalid_token', 'A bearer access token is required.', options.realm, { bare: true }) }
  }
  if ('malformed' in read) {
    return { refusal: refusal(400, 'invalid_request', 'The Authorization header is malformed.', options.realm) }
  }

  let principal: AccessTokenPrincipal
  try {
    principal = await verifier.verify(read.token)
  } catch (err) {
    if (err instanceof AccessTokenError && err.kind === 'invalid') {
      return { refusal: refusal(401, 'invalid_token', DESCRIPTIONS[err.code as InvalidTokenCode], options.realm) }
    }
    return {
      refusal: {
        status: 503,
        error: 'temporarily_unavailable',
        description: 'The access token cannot be verified right now.',
        headers: { 'Retry-After': RETRY_AFTER_SEC },
      },
    }
  }

  const scopeRefusal = checkScopes(principal, options)
  return scopeRefusal ? { refusal: scopeRefusal } : { principal }
}

export function checkScopes(principal: AccessTokenPrincipal, options: ChallengeOptions): Refusal | null {
  const { scopes = [], anyScope = [] } = options
  if (!hasScopes(principal.scopes, scopes)) {
    return refusal(403, 'insufficient_scope', 'The access token lacks a required scope.', options.realm, { scope: scopes.join(' ') })
  }
  if (anyScope.length > 0 && !hasAnyScope(principal.scopes, anyScope)) {
    return refusal(403, 'insufficient_scope', 'The access token lacks a required scope.', options.realm, { scope: anyScope[0] })
  }
  return null
}

export function refusalBody(refusal: Refusal): { error: RefusalError; error_description: string } {
  return { error: refusal.error, error_description: refusal.description }
}

export function writeRefusal(refusal: Refusal, res: ResponseLike): void {
  res.statusCode = refusal.status
  for (const [name, value] of Object.entries(refusal.headers)) res.setHeader(name, value)
  res.setHeader('Content-Type', 'application/json')
  res.setHeader('Cache-Control', 'no-store')
  res.end(JSON.stringify(refusalBody(refusal)))
}

/*
 * RFC 6750 section 3. A request with no credentials gets a challenge without an error code. The
 * realm is a quoted-string; error_description and scope may not contain quotes or backslashes at all.
 */
function refusal(
  status: 400 | 401 | 403,
  error: RefusalError,
  description: string,
  realm: string | undefined,
  extra: { bare?: boolean; scope?: string } = {},
): Refusal {
  const params: string[] = []
  if (realm !== undefined) params.push(`realm="${realm.replace(/[\\"]/g, '\\$&')}"`)
  if (!extra.bare) {
    params.push(`error="${error}"`, `error_description="${stripUnquotable(description)}"`)
    if (extra.scope) params.push(`scope="${stripUnquotable(extra.scope)}"`)
  }
  const challenge = params.length > 0 ? `Bearer ${params.join(', ')}` : 'Bearer'
  return { status, error, description, headers: { 'WWW-Authenticate': challenge } }
}

function stripUnquotable(value: string): string {
  return value.replace(/[^\x20-\x21\x23-\x5B\x5D-\x7E]/g, '')
}
