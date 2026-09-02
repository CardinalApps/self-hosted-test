import authAPI from './authAPI'
import { JWT_TYPE, getJWT } from './jwt'

export type PublicProfileAvatar = {
  type?: 'color' | 'image',
  image?: string | null,
  initials?: string | null,
  color?: string | null,
}

/**
 * The whole of what a findable account shows. Nothing else about it — not its cloud user ID, not
 * its email — is ever part of a search result.
 */
export type PublicProfile = {
  publicUserId: string,
  publicName: string,
  avatar?: PublicProfileAvatar | null,
}

/* Why a search came back with nothing. `search_limit` is the cloud's own code for the 15-per-five-
   minutes ceiling; the other two are this side's names for the two ways the call never landed. */
export type PublicProfileSearchFailure = 'search_limit' | 'signed_out' | 'unavailable'

export type PublicProfileSearchResult = {
  profiles: PublicProfile[],
  failure: PublicProfileSearchFailure | null,
}

export const MIN_SEARCH_LENGTH = 2

const EMPTY: PublicProfileSearchResult = { profiles: [], failure: null }

let ownPublicUserId: string | null | undefined

/**
 * The signed-in account's own public identifier, or null when it has none (or it cannot be
 * fetched). Cached for the session — the id is minted once and never changes.
 *
 * A search box that offers the searcher their own row is offering a target the invitations
 * backend is guaranteed to refuse, so callers filter it out with this.
 */
export const fetchOwnPublicUserId = async (): Promise<string | null> => {
  if (ownPublicUserId !== undefined) {
    return ownPublicUserId
  }

  if (!hasCloudSession()) {
    return null
  }

  try {
    const user = await authAPI<{ publicUserId?: string | null }>('/user', 'GET')
    ownPublicUserId = user?.publicUserId || null
  } catch {
    // Left uncached so a later call can try again
    return null
  }

  return ownPublicUserId
}

/**
 * Whether this term is a public identifier rather than a name.
 *
 * People pass their ID around in its `xxxx-xxxx-xxxx` display form, so a search box that only ever
 * searched names would never find the account someone was handed the ID for.
 */
export const isPublicUserId = (term?: string | null): boolean => {
  return /^[a-zA-Z]{4}[-\s]?[a-zA-Z]{4}[-\s]?[a-zA-Z]{4}$/.test((term || '').trim())
}

/**
 * Whether this browser holds a Cardinal Cloud session. Searching runs on the signed-in person's own
 * cloud account, so an admin signed in only to this server has nothing to search with.
 */
export const hasCloudSession = (): boolean => {
  return !!getJWT(JWT_TYPE.CLOUD_USER)
}

/**
 * Searches Cardinal Cloud for findable accounts, by name or by exact public identifier.
 *
 * This never throws and never rejects. A search box that reported failures the way a mutation does
 * would toast on every keystroke past the rate limit, so every outcome — a refusal, a rate limit,
 * an unreachable cloud — comes back as a `failure` for the caller to render in place of results.
 */
export const searchPublicProfiles = async (
  { name, publicUserId, instanceId }: { name?: string, publicUserId?: string, instanceId?: string },
): Promise<PublicProfileSearchResult> => {
  const term = (name || '').trim()
  const id = (publicUserId || '').trim()

  if (!instanceId || (!term && !id) || (term && id)) {
    return EMPTY
  }

  if (term && term.length < MIN_SEARCH_LENGTH) {
    return EMPTY
  }

  if (!hasCloudSession()) {
    return { profiles: [], failure: 'signed_out' }
  }

  const params = new URLSearchParams(
    term ? { name: term, instanceId } : { publicUserId: id, instanceId },
  )

  let response: Response

  try {
    response = await authAPI<Response>(`/public-profiles?${params.toString()}`, 'GET', {
      returnRawResponse: true,
    })
  } catch {
    return { profiles: [], failure: 'unavailable' }
  }

  if (response.status === 429) {
    return { profiles: [], failure: 'search_limit' }
  }

  if (!response.ok) {
    // A refusal of the terms is the caller's own bug, and there is nothing for the admin to do about it
    return response.status === 400 ? EMPTY : { profiles: [], failure: 'unavailable' }
  }

  const body = await response.json().catch(() => null)

  return { profiles: Array.isArray(body) ? body as PublicProfile[] : [], failure: null }
}
