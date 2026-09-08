import { describe, it, expect, beforeEach } from 'vitest'

import {
  discardSession,
  forgetServer,
  hasResumableSession,
  recallServer,
  recordSessionServer,
  rememberServer,
} from './memory'
import { getJWT, JWT_TYPE, MEDIA_SERVER_USER_JWT_LOCALSTORAGE_KEY, setJWT } from '../../../lib/auth/jwt'

// An unsigned JWT whose exp is `secondsFromNow` away; only the payload is read
const jwtExpiringIn = (secondsFromNow: number): string => {
  const encode = (value: object) => btoa(JSON.stringify(value)).replace(/=+$/, '')
  return `${encode({ alg: 'none' })}.${encode({ exp: Math.floor(Date.now() / 1000) + secondsFromNow })}.sig`
}

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
})

describe('the last server', () => {
  it('is remembered until forgotten', () => {
    expect(recallServer()).toBeNull()

    rememberServer('inst-1')
    expect(recallServer()).toBe('inst-1')

    rememberServer('inst-2')
    expect(recallServer()).toBe('inst-2')

    forgetServer()
    expect(recallServer()).toBeNull()
  })
})

describe('hasResumableSession', () => {
  it('resumes a live token recorded for the same server', () => {
    setJWT(jwtExpiringIn(600), JWT_TYPE.MEDIA_SERVER_USER)
    recordSessionServer('inst-1')

    expect(hasResumableSession('inst-1')).toBe(true)
  })

  // The one-slot token must never be presented to a server it was not issued by
  it('refuses a token recorded for another server', () => {
    setJWT(jwtExpiringIn(600), JWT_TYPE.MEDIA_SERVER_USER)
    recordSessionServer('inst-1')

    expect(hasResumableSession('inst-2')).toBe(false)
  })

  it('refuses an expired token, a token with no recorded server, and no token at all', () => {
    expect(hasResumableSession('inst-1')).toBe(false)

    setJWT(jwtExpiringIn(600), JWT_TYPE.MEDIA_SERVER_USER)
    expect(hasResumableSession('inst-1')).toBe(false)

    recordSessionServer('inst-1')
    setJWT(jwtExpiringIn(-5), JWT_TYPE.MEDIA_SERVER_USER)
    expect(hasResumableSession('inst-1')).toBe(false)
  })

  it('refuses a token it cannot read', () => {
    localStorage.setItem(MEDIA_SERVER_USER_JWT_LOCALSTORAGE_KEY, 'not-a-jwt')
    recordSessionServer('inst-1')

    expect(hasResumableSession('inst-1')).toBe(false)
  })
})

describe('discardSession', () => {
  it('clears the token and its recorded server together', () => {
    setJWT(jwtExpiringIn(600), JWT_TYPE.MEDIA_SERVER_USER)
    recordSessionServer('inst-1')

    discardSession()

    expect(getJWT(JWT_TYPE.MEDIA_SERVER_USER)).toBeNull()
    expect(hasResumableSession('inst-1')).toBe(false)
  })
})
