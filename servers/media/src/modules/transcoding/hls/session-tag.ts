import { createHash } from 'crypto'

/**
 * What logs may say about a transcode session: a tag that tells sessions apart without being the
 * credential, or any part of it.
 */
export const sessionTag = (sessionId: string): string => createHash('sha256').update(sessionId).digest('base64url').slice(0, 8)

// A session id in a request path, on the playback routes and the bench's
const SESSION_IN_PATH = /(\/transcode\/(?:bench\/)?sessions\/)([\w-]+)/g

/**
 * The path with every transcode session id in it replaced by its tag, `~` first so a redacted
 * path can't be mistaken for a working one.
 */
export const redactSessionIds = (path: string): string => path.replace(SESSION_IN_PATH, (_, prefix: string, id: string) => `${prefix}~${sessionTag(id)}`)
