import { deleteJWT, getJWT, isJwtExpired, JWT_TYPE } from '../../../lib/auth/jwt'

const LAST_SERVER_KEY = '@cardinal/cloud_gate_last_server'
const SESSION_SERVER_KEY = '@cardinal/media_server_user_tolkien_instance'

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

/*
 * The server the gate connected to last time. It is only honoured while that server is still on
 * the account's list and connectable, so a stale id, or one from another account that used this
 * browser, is simply ignored.
 */
export const recallServer = (): string | null => read(LAST_SERVER_KEY)
export const rememberServer = (instanceId: string): void => write(LAST_SERVER_KEY, instanceId)
export const forgetServer = (): void => write(LAST_SERVER_KEY, null)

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
