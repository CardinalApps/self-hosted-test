import { describe, it, expect, beforeEach } from 'vitest'

import {
  discardSession,
  forgetConnection,
  hasResumableSession,
  recallConnection,
  recallServer,
  recordSessionServer,
  rememberConnection,
} from './memory'
import { DEMO_INSTANCE_ID } from './demo'
import { getJWT, JWT_TYPE, MEDIA_SERVER_USER_JWT_LOCALSTORAGE_KEY, setJWT } from '../../../lib/auth/jwt'
import { DEMO_MEDIA_SERVER } from '@cardinalapps/topology/src/media-server/demo'

const LAST_SERVER_KEY = '@cardinal/cloud_gate_last_server'

const connection = {
  instanceId: 'inst-1',
  name: 'Basement',
  origin: 'https://basement.test',
  kind: 'direct' as const,
}

// An unsigned JWT whose exp is `secondsFromNow` away; only the payload is read
const jwtExpiringIn = (secondsFromNow: number): string => {
  const encode = (value: object) => btoa(JSON.stringify(value)).replace(/=+$/, '')
  return `${encode({ alg: 'none' })}.${encode({ exp: Math.floor(Date.now() / 1000) + secondsFromNow })}.sig`
}

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
})

describe('the last connection', () => {
  it('is remembered until forgotten', () => {
    expect(recallConnection()).toBeNull()

    rememberConnection(connection)
    expect(recallConnection()).toEqual(connection)

    rememberConnection({ ...connection, origin: 'https://relay.test/r/inst-1', kind: 'relay' })
    expect(recallConnection()).toEqual({ ...connection, origin: 'https://relay.test/r/inst-1', kind: 'relay' })

    forgetConnection()
    expect(recallConnection()).toBeNull()
  })

  it('names the server on its own, which is all the picker needs', () => {
    expect(recallServer()).toBeNull()

    rememberConnection(connection)
    expect(recallServer()).toBe('inst-1')

    forgetConnection()
    expect(recallServer()).toBeNull()
  })

  /* Builds before this one wrote the id and nothing else. That server is still worth auto-selecting;
     it just has no origin to resume against. */
  it('still names the server from a record that predates the origin', () => {
    localStorage.setItem(LAST_SERVER_KEY, 'inst-legacy')

    expect(recallServer()).toBe('inst-legacy')
    expect(recallConnection()).toBeNull()
  })

  it('refuses a record missing anything the resume needs', () => {
    localStorage.setItem(LAST_SERVER_KEY, JSON.stringify({ instanceId: 'inst-1', name: 'Basement' }))
    expect(recallConnection()).toBeNull()
    expect(recallServer()).toBe('inst-1')

    localStorage.setItem(LAST_SERVER_KEY, JSON.stringify({ ...connection, kind: 'carrier-pigeon' }))
    expect(recallConnection()).toBeNull()

    localStorage.setItem(LAST_SERVER_KEY, JSON.stringify({ ...connection, origin: '' }))
    expect(recallConnection()).toBeNull()
  })
})

describe('the last connection, on the demo', () => {
  const demo = { instanceId: DEMO_INSTANCE_ID, name: 'Cardinal Demo', origin: DEMO_MEDIA_SERVER.origin, kind: 'direct' as const, demo: true }

  it('is remembered as the demo', () => {
    rememberConnection(demo)

    expect(recallConnection()).toEqual(demo)
    expect(recallServer()).toBe(DEMO_INSTANCE_ID)
  })

  // The address is the build's, not the visitor's memory of it, so a moved demo is followed
  it('points at the demo this build knows, whatever origin was written', () => {
    localStorage.setItem(LAST_SERVER_KEY, JSON.stringify({ ...demo, origin: 'https://old-demo.test', kind: 'relay' }))

    expect(recallConnection()).toEqual(demo)
  })

  it('is an ordinary server when the flag is anything but true', () => {
    rememberConnection({ ...connection, demo: false })
    expect(recallConnection()).toEqual(connection)

    localStorage.setItem(LAST_SERVER_KEY, JSON.stringify({ ...connection, demo: 'yes' }))
    expect(recallConnection()).toEqual(connection)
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
