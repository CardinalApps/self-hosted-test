export type InvalidTokenCode =
  | 'malformed'
  | 'signature'
  | 'algorithm'
  | 'type'
  | 'issuer'
  | 'audience'
  | 'expired'
  | 'not_yet_valid'
  | 'issued_in_future'
  | 'missing_claim'
  | 'unknown_key'

/*
 * `invalid` means the token itself was refused, so the client should drop it and sign in again.
 * `unavailable` means the signing keys could not be fetched, which says nothing about the token;
 * answering that with a 401 would sign every user out whenever the issuer is unreachable.
 */
export class AccessTokenError extends Error {
  constructor(
    readonly kind: 'invalid' | 'unavailable',
    readonly code: InvalidTokenCode | 'keys_unavailable',
    message: string,
  ) {
    super(message)
    this.name = 'AccessTokenError'
  }

  static invalid(code: InvalidTokenCode, message: string): AccessTokenError {
    return new AccessTokenError('invalid', code, message)
  }

  static unavailable(message: string): AccessTokenError {
    return new AccessTokenError('unavailable', 'keys_unavailable', message)
  }
}
