import type { GateIdentity } from './identity'
import type { RememberedServerUser } from './memory'
import type { PublicUsersSummary } from './publicUsers'

/*
 * The rows of the "Who's watching" panel for one server, in the order they are offered. The
 * Cardinal account is whoever is signed in to Cardinal now, not whoever was last time; a local
 * account remembered here still needs its password, since none is ever kept.
 */
export type WhosWatchingCandidate =
  | { kind: 'cardinal', name?: string, last: boolean }
  | { kind: 'local', localUserId: string, username: string, name?: string, last: boolean }
  | { kind: 'guest', localUserId: string, last: boolean }
  | { kind: 'sign-in' }

export type WhosWatchingInput = {
  cloudSignedIn: boolean,
  // The Cardinal account's public name, once it is known.
  cloudName?: string,
  remembered: RememberedServerUser[],
  // The server's sign-in list: undefined while it is being asked for, null when it did not answer.
  publicUsers?: PublicUsersSummary | null,
}

export const whosWatchingCandidates = ({
  cloudSignedIn,
  cloudName,
  remembered,
  publicUsers,
}: WhosWatchingInput): WhosWatchingCandidate[] => {
  const last = remembered[0]
  const candidates: WhosWatchingCandidate[] = []

  if (cloudSignedIn) {
    candidates.push({ kind: 'cardinal', name: cloudName || undefined, last: last?.kind === 'cardinal' })
  }

  for (const user of remembered) {
    if (user.kind === 'local') {
      candidates.push({
        kind: 'local',
        localUserId: user.localUserId,
        username: user.username,
        name: user.name,
        last: user === last,
      })
    }
  }

  candidates.push({ kind: 'sign-in' })

  // Only the server can say whether Guest is on, and it says so by listing the account.
  const guest = publicUsers?.guest

  if (guest) {
    candidates.push({
      kind: 'guest',
      localUserId: guest.localUserId,
      last: last?.kind === 'guest' && last.localUserId === guest.localUserId,
    })
  }

  return candidates
}

export type LocalCredentials = { username: string, password: string }

/* A candidate as something the gate can sign in as. A local account, remembered or typed, has no
   identity until its password is given, so it yields nothing without credentials. */
export const identityFor = (
  candidate: WhosWatchingCandidate,
  credentials?: LocalCredentials,
): GateIdentity | undefined => {
  switch (candidate.kind) {
    case 'cardinal':
      return { kind: 'cardinal' }
    case 'guest':
      return { kind: 'guest', localUserId: candidate.localUserId }
    default:
      return credentials?.username && credentials.password !== undefined
        ? { kind: 'local', username: credentials.username, password: credentials.password }
        : undefined
  }
}

export type ContinueChecks = {
  cloudSignedIn: boolean,
  // A Media Server session for this server is in storage and still inside its access token.
  sessionLive: boolean,
  /* A server the gate connected to before it remembered users was always signed in to as the
     Cardinal account, so with nobody remembered that is who it continues as. */
  assumeCardinal?: boolean,
}

/*
 * Who choosing a server continues as without asking. Undefined means the panel has to ask: nobody
 * was remembered there, or the one who was needs a password, or the Cardinal account they used is
 * no longer signed in.
 */
export const continueIdentity = (
  last: RememberedServerUser | undefined,
  { cloudSignedIn, sessionLive, assumeCardinal = false }: ContinueChecks,
): GateIdentity | undefined => {
  if (sessionLive) {
    return { kind: 'resume' }
  }

  const kind = last?.kind ?? (assumeCardinal ? 'cardinal' : undefined)

  if (kind === 'cardinal') {
    return cloudSignedIn ? { kind: 'cardinal' } : undefined
  }

  if (last?.kind === 'guest') {
    return { kind: 'guest', localUserId: last.localUserId }
  }

  return undefined
}
