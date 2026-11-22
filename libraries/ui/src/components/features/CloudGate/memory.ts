import { DEMO_MEDIA_SERVER } from '@cardinalapps/topology/src/media-server/demo'

import { deleteJWT, getJWT, isJwtExpired, JWT_TYPE } from '../../../lib/auth/jwt'

const LAST_SERVER_KEY = '@cardinal/cloud_gate_last_server'
const SESSION_SERVER_KEY = '@cardinal/media_server_user_tolkien_instance'

/*
 * The connection the gate was on last time, in enough detail to reopen without asking the cloud
 * anything: which server, what to call it on screen, and the URL that reached it over which path.
 */
export type LastConnection = {
  instanceId: string,
  name: string,
  origin: string,
  kind: 'direct' | 'relay',
  // The public demo, which is reached without the cloud and so is resumed without it too.
  demo?: boolean,
}

/* Storage can be absent (a server render) or throw (site data blocked); the gate must behave the
   same with no memory at all, which is exactly how it behaved before it had any. */
const read = (key: string): string | null => {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

const write = (key: string, value: string | null): void => {
  try {
    if (value === null) {
      localStorage.removeItem(key)
    } else {
      localStorage.setItem(key, value)
    }
  } catch {
    // No memory this session.
  }
}

/* Builds before the origin was remembered wrote the bare instance id, so anything that is not a
   record is read as one: that server is still worth auto-selecting, it just cannot be resumed. */
const readRecord = (): Partial<LastConnection> | null => {
  const raw = read(LAST_SERVER_KEY)

  if (!raw) {
    return null
  }

  try {
    const parsed: unknown = JSON.parse(raw)

    return parsed && typeof parsed === 'object' ? parsed as Partial<LastConnection> : { instanceId: raw }
  } catch {
    return { instanceId: raw }
  }
}

const nonEmpty = (value: unknown): value is string => typeof value === 'string' && value !== ''

/*
 * The server the gate connected to last time. It is only honoured while that server is still on
 * the account's list and connectable, so a stale id, or one from another account that used this
 * browser, is simply ignored.
 */
export const recallServer = (): string | null => {
  const instanceId = readRecord()?.instanceId
  return nonEmpty(instanceId) ? instanceId : null
}

/*
 * The whole of last time's connection, or nothing. A half-written record resumes nothing: pointing
 * the app at an origin the gate is not sure of costs more than asking the cloud again.
 */
export const recallConnection = (): LastConnection | null => {
  const record = readRecord()

  if (!record || !nonEmpty(record.instanceId) || !nonEmpty(record.name)) {
    return null
  }

  if (record.demo === true) {
    return { instanceId: record.instanceId, name: record.name, origin: DEMO_MEDIA_SERVER.origin, kind: 'direct', demo: true }
  }

  if (!nonEmpty(record.origin)) {
    return null
  }

  if (record.kind !== 'direct' && record.kind !== 'relay') {
    return null
  }

  return { instanceId: record.instanceId, name: record.name, origin: record.origin, kind: record.kind }
}

export const rememberConnection = (connection: LastConnection): void =>
  write(LAST_SERVER_KEY, JSON.stringify(connection))

export const forgetConnection = (): void => write(LAST_SERVER_KEY, null)

/*
 * Which server the stored Media Server session belongs to. There is one token slot for every
 * server, so the gate records the owner when a session opens and checks it before reusing the
 * slot: a token from another server is never presented to this one.
 */
export const recordSessionServer = (instanceId: string): void => write(SESSION_SERVER_KEY, instanceId)

/*
 * Whether the stored session can carry on for this server without signing in again. Only a token
 * still inside its fifteen minutes qualifies: the app refreshes an expired one itself once it is
 * running, but the gate has no refresh path of its own before then, and a fresh sign-in is cheap.
 */
export const hasResumableSession = (instanceId: string): boolean => {
  const token = getJWT(JWT_TYPE.MEDIA_SERVER_USER)

  if (typeof token !== 'string' || token === '' || read(SESSION_SERVER_KEY) !== instanceId) {
    return false
  }

  try {
    return !isJwtExpired(token)
  } catch {
    return false
  }
}

// Drops a session that cannot be resumed here, so it never rides along on the sign-in that replaces it.
export const discardSession = (): void => {
  deleteJWT(JWT_TYPE.MEDIA_SERVER_USER)
  write(SESSION_SERVER_KEY, null)
}
