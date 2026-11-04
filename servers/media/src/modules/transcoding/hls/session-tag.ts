import { createHash } from 'crypto'

/**
 * What logs may say about a transcode session: a tag that tells sessions apart without being the
 * credential, or any part of it.
 */
export const sessionTag = (sessionId: string): string => createHash('sha256').update(sessionId).digest('base64url').slice(0, 8)
