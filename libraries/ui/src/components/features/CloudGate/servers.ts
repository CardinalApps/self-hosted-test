import authAPI from '../../../lib/auth/authAPI'

/* One row of GET /user/claims: a link between a cloud account and one app on one self-hosted
   server. The same server appears once per app the account has signed into there. */
export type CloudClaim = {
  claimId: string,
  appId: string,
  appNameSetByUser: string,
  instanceId: string,
  createdAt?: string,
  lastSeen?: string,
  originHistory?: string,
}

// GET /user/server-slots. `instanceIds` are the servers currently holding a Remote Access token.
export type ServerSlots = {
  used: number,
  limit: number,
  instanceIds: string[],
}

export type CloudServerOption = {
  instanceId: string,
  name: string,
  lastSeen?: string,
  // False when the server is claimed but has no Remote Access slot, so nothing can dial it.
  connectable: boolean,
  // The public demo, which is listed for everyone and reached without the matchmaker.
  demo?: boolean,
}

export type CloudServerList = {
  servers: CloudServerOption[],
  slots: ServerSlots,
}

const timestamp = (value?: string): number => {
  const parsed = value ? Date.parse(value) : NaN
  return Number.isNaN(parsed) ? 0 : parsed
}

/*
 * Folds the claim list into one row per server. A claim is per app, so an account that uses Music
 * and Photos on the same box has two claims naming it; the most recently seen one supplies the
 * name. A server is connectable only while it occupies a Remote Access slot — the rest are still
 * listed, because hiding a server the user knows they own reads as data loss rather than a setting
 * they can go turn on.
 */
export const mergeServerList = (claims: CloudClaim[], slots: ServerSlots): CloudServerOption[] => {
  const connectableIds = new Set(slots?.instanceIds ?? [])
  const byInstance = new Map<string, CloudServerOption>()

  for (const claim of claims ?? []) {
    if (!claim?.instanceId) {
      continue
    }

    const existing = byInstance.get(claim.instanceId)

    if (existing && timestamp(existing.lastSeen) >= timestamp(claim.lastSeen)) {
      continue
    }

    byInstance.set(claim.instanceId, {
      instanceId: claim.instanceId,
      name: claim.appNameSetByUser || claim.instanceId,
      lastSeen: claim.lastSeen,
      connectable: connectableIds.has(claim.instanceId),
    })
  }

  return [...byInstance.values()].sort((a, b) => {
    if (a.connectable !== b.connectable) {
      return a.connectable ? -1 : 1
    }
    return timestamp(b.lastSeen) - timestamp(a.lastSeen)
  })
}

/* The one server to open without asking. Anything else — none, or a choice — is the user's call. The
   demo is never that server: it is on every list, and someone who has a server of their own came for it. */
export const autoSelectableServer = (servers: CloudServerOption[]): CloudServerOption | undefined => {
  const connectable = servers.filter((server) => server.connectable && !server.demo)
  return connectable.length === 1 ? connectable[0] : undefined
}

/*
 * Both halves of the picker's data. They are fetched together because a claim list without slot
 * occupancy cannot say which servers are dialable, and a picker that guesses that would offer
 * servers it then fails to reach.
 */
export const fetchCloudServers = async (): Promise<CloudServerList> => {
  const [claims, slots] = await Promise.all([
    authAPI<CloudClaim[]>('/user/claims'),
    authAPI<ServerSlots>('/user/server-slots'),
  ])

  return {
    servers: mergeServerList(claims, slots),
    slots,
  }
}
