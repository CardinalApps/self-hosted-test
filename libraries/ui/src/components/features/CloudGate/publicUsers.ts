import { mediaServerAPI } from '@cardinalapps/topology/src/media-server/edge/mediaServerAPI'

import { CARDINAL_APP_HEADER } from '../../../lib/mediaServer/mediaServerAPI'
import type { UserType } from '../../../types/user'

// The Media Server's sign-in list, which answers without a token. The Guest Account is on it only while it is enabled.
export const PUBLIC_USERS_PATH = '/api/v1/users/public'

export type PublicUsersSummary = {
  // The Guest Account's local user id, or null when the server has Guest turned off.
  guest: { localUserId: string } | null,
  // The server owner, for "Hosted by"; a server whose owner is unclaimed or conflicted has none.
  owner?: { localUserId: string, name?: string },
}

export const summarizePublicUsers = (users: unknown): PublicUsersSummary => {
  const list = Array.isArray(users) ? users as UserType[] : []
  const guest = list.find((user) => user?.designation === 'guest_account' && user.userId)
  const owner = list.find((user) => user?.userId && (user.isOwner ?? user.role === 'owner'))

  return {
    guest: guest ? { localUserId: guest.userId } : null,
    owner: owner
      ? { localUserId: owner.userId, name: owner.cachedCloudUser?.publicName || owner.username || undefined }
      : undefined,
  }
}

export type FetchPublicUsersOptions = {
  app?: string,
  signal?: AbortSignal,
  timeoutMs?: number,
  fetchImpl?: typeof mediaServerAPI,
}

/*
 * The sign-in list of a server the app is not pointed at yet, so it goes by origin rather than
 * through the app's API layer. Null when the server did not answer: whether it has a Guest Account
 * is then unknown, which is not the same as it having none.
 */
export const fetchPublicUsers = async (
  origin: string,
  { app, signal, timeoutMs, fetchImpl = mediaServerAPI }: FetchPublicUsersOptions = {},
): Promise<PublicUsersSummary | null> => {
  const controller = new AbortController()
  const abort = () => controller.abort()
  const timer = timeoutMs ? setTimeout(abort, timeoutMs) : undefined
  signal?.addEventListener('abort', abort)

  try {
    const response = await fetchImpl(`${origin}${PUBLIC_USERS_PATH}`, {
      headers: app ? { [CARDINAL_APP_HEADER]: app } : {},
      signal: controller.signal,
    })

    return response.ok ? summarizePublicUsers(await response.json()) : null
  } catch {
    return null
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', abort)
  }
}
