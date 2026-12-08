import * as fs from 'fs'
import * as crypto from 'crypto'
import * as fsExtra from 'fs-extra'
import { Logger } from '@nestjs/common'
import jwtDecode from 'jwt-decode'

import { getAppDir } from './env'

export type LocalUserJWTPayload = {
  uid: string,
  role: string,
  sid: string,
  sso?: boolean,
  iat: number,
  exp: number,
  [key: string]: string | boolean | number | null,
}

export type CloudUserJWTPayload = {
  sub: string,
  role: string,
  sid: string,
  scope: string,
  type: 'access' | 'refresh',
  tap?: boolean,
  iat: number,
  exp: number,
  [key: string]: string | boolean | number | null,
}

/**
 * Returns the *unverified* token given in the Authorization header.
 */
export const getJWTFromHeaders = (headers): string | undefined | null => {
  const token = headers?.['authorization']?.split(' ')?.pop()

  if (token === 'null') {
    return null
  }

  if (token === 'undefined') {
    return undefined
  }

  return token
}

/**
 * Returns the *unverified* token given as the `token` query parameter, or the
 * deprecated `authorization` alias. Used for HTML5 Audio and EventSource
 * requests where the browser cannot set custom headers.
 */
export const getJWTFromQuery = (query): string | undefined | null => {
  const token = query?.['token'] ?? query?.['authorization']

  if (token === 'null') {
    return null
  }

  if (token === 'undefined') {
    return undefined
  }

  return token
}

/**
 * Personal access tokens are opaque secrets, not JWTs. The prefix is what tells
 * the two apart on the wire, and it is also what lets a leaked token be
 * recognised for what it is by secret scanners.
 */
export const PERSONAL_ACCESS_TOKEN_PREFIX = 'cardinal_pat_'

export const isPersonalAccessToken = (value: unknown): boolean => {
  return typeof value === 'string' && value.startsWith(PERSONAL_ACCESS_TOKEN_PREFIX)
}

/**
 * Returns the personal access token given in the Authorization header, if the
 * header carries one. Returns undefined for anything else, including JWTs, so
 * the JWT path keeps them.
 */
export const getPersonalAccessTokenFromHeaders = (headers): string | undefined => {
  const token = headers?.['authorization']?.split(' ')?.pop()

  return isPersonalAccessToken(token) ? token : undefined
}

/**
 * Returns the personal access token given as the `token` query parameter, or
 * the deprecated `authorization` alias.
 */
export const getPersonalAccessTokenFromQuery = (query): string | undefined => {
  const token = query?.['token'] ?? query?.['authorization']

  return isPersonalAccessToken(token) ? token : undefined
}

/**
 * Returns the *unverified* token given in the CardinalTolkien header.
 */
export const getCardinalTolkienFromHeaders = (headers): string | undefined | null => {
  const token = headers?.['cardinaltolkien']?.split(' ')?.pop()

  if (token === 'null') {
    return null
  }

  if (token === 'undefined') {
    return undefined
  }

  return token
}


export const getJWTPayload = (JWT): Record<string, unknown> => {
  return jwtDecode(JWT)
}

const MIN_SIGNING_SECRET_LENGTH = 32

export const generateSigningSecret = () => {
  return crypto.randomBytes(64).toString('hex')
}

/**
 * Returns the JWT signing secret.
 *
 * 1. If a secret is given in the env vars, use it.
 * 2. If a cached secret exists in the OS, use it.
 * 3. If one does not exist, generate it and use it.
 *
 * Every session token is signed with this secret, so there is no fallback: a constant would be
 * readable in the open-source code and let anyone sign a session for any user. Without a secret of
 * its own the server refuses to start.
 */
export const getSigningSecret = () => {
  // Read raw: envVar would turn an all-digit secret into a number and 'true' into a boolean, which jwt cannot sign with.
  const override = process.env.SIGNING_SECRET

  if (override !== undefined) {
    if (!override.trim()) {
      throw new Error('SIGNING_SECRET is set but blank. Remove it to use a generated secret, or set it to a long random value.')
    }

    if (override.length < MIN_SIGNING_SECRET_LENGTH) {
      Logger.warn(`SIGNING_SECRET is shorter than ${MIN_SIGNING_SECRET_LENGTH} characters, so session tokens are easier to forge.`, 'Environment')
    }

    return override
  }

  const fileOnClientMachine = getAppDir('signing_secret_DO_NOT_SHARE')

  try {
    fsExtra.ensureFileSync(fileOnClientMachine)
    const cached = fs.readFileSync(fileOnClientMachine, 'utf-8').trim()

    // The file is only ever written by this function, so a short value means it was truncated or hand-edited.
    if (cached.length >= MIN_SIGNING_SECRET_LENGTH) {
      return cached
    }

    Logger.log('Generating signing secret.', 'Environment')

    const newSecret = generateSigningSecret()
    fs.writeFileSync(fileOnClientMachine, newSecret)

    return newSecret
  } catch (error) {
    throw new Error(`Cannot read or store the signing secret at ${fileOnClientMachine} (${error.message}). Make the app directory writable, or set SIGNING_SECRET.`)
  }
}
