import { DEMO_MEDIA_SERVER } from '@cardinalapps/topology/src/media-server/demo'

import { deleteJWT, getJWT, isJwtExpired, JWT_TYPE } from '../../../lib/auth/jwt'

const LAST_SERVER_KEY = '@cardinal/cloud_gate_last_server'
const SESSION_SERVER_KEY = '@cardinal/media_server_user_tolkien_instance'
const SERVER_USERS_KEY = '@cardinal/cloud_gate_server_users'

// How many identities a server keeps, newest first. Enough for a household, few enough to scan.
export const SERVER_USERS_LIMIT = 5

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

/*
 * Who has watched on a server from this browser. `localUserId` is the Media Server's own (the
 * local IDP's) id for the user; `cloudUserId` is the Cardinal account's, which the local user
 * carries as its `cardinalId`. Nothing here signs anyone in: a password is never kept, and the one
 * session token there is stays in its own slot.
 */
export type RememberedServerUser =
  | { kind: 'cardinal', localUserId: string, cloudUserId?: string, name?: string, usedAt: number }
  | { kind: 'guest', localUserId: string, usedAt: number }
  | { kind: 'local', localUserId: string, username: string, name?: string, usedAt: number }

const USER_KINDS: readonly string[] = ['cardinal', 'guest', 'local']

const isRememberedUser = (value: unknown): value is RememberedServerUser => {
  const user = value as { kind?: unknown, localUserId?: unknown, usedAt?: unknown, username?: unknown } | null

  return Boolean(user)
    && USER_KINDS.includes(user.kind as string)
    && nonEmpty(user.localUserId)
    && typeof user.usedAt === 'number'
    && (user.kind !== 'local' || nonEmpty(user.username))
}

const readServerUsers = (): Record<string, unknown> => {
  try {
    const parsed: unknown = JSON.parse(read(SERVER_USERS_KEY) ?? '{}')
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed as Record<string, unknown> : {}
  } catch {
    return {}
  }
}

// One entry per kind and local user, so signing in again moves a user to the front rather than adding a copy.
const sameIdentity = (a: RememberedServerUser, b: RememberedServerUser): boolean =>
  a.kind === b.kind && a.localUserId === b.localUserId

// Everyone who has signed in on this server from here, the most recent first.
export const recallServerUsers = (instanceId: string): RememberedServerUser[] => {
  const users = readServerUsers()[instanceId]
  return Array.isArray(users) ? users.filter(isRememberedUser) : []
}

export const lastServerUser = (instanceId: string): RememberedServerUser | undefined =>
  recallServerUsers(instanceId)[0]

const writeServerUsers = (instanceId: string, users: RememberedServerUser[]): void => {
  const all = readServerUsers()
  all[instanceId] = users
  write(SERVER_USERS_KEY, JSON.stringify(all))
}

// Copied field by field, so whatever else the caller's object carries never reaches storage.
const recordOf = (user: RememberedServerUser): RememberedServerUser => {
  switch (user.kind) {
    case 'guest':
      return { kind: 'guest', localUserId: user.localUserId, usedAt: user.usedAt }
    case 'local':
      return { kind: 'local', localUserId: user.localUserId, username: user.username, name: user.name, usedAt: user.usedAt }
    default:
      return { kind: 'cardinal', localUserId: user.localUserId, cloudUserId: user.cloudUserId, name: user.name, usedAt: user.usedAt }
  }
}

export const rememberServerUser = (instanceId: string, user: RememberedServerUser): void =>
  writeServerUsers(instanceId, [
    recordOf(user),
    ...recallServerUsers(instanceId).filter((existing) => !sameIdentity(existing, user)),
  ].slice(0, SERVER_USERS_LIMIT))

export const forgetServerUser = (instanceId: string, user: RememberedServerUser): void =>
  writeServerUsers(instanceId, recallServerUsers(instanceId).filter((existing) => !sameIdentity(existing, user)))
