import { useEffect, useState } from 'react'

import { recallServerUsers } from './memory'
import { fetchPublicUsers } from './publicUsers'
import type { PublicUsersSummary } from './publicUsers'
import { identityFor, whosWatchingCandidates } from './whosWatching'
import type { LocalCredentials, WhosWatchingCandidate } from './whosWatching'
import type { GateFailure } from './phase'
import type { ServerRow } from './serverList'
import type { CloudGateRuntime } from './useCloudGateRuntime'
import type { GateIdentity } from './identity'

export type WhosWatchingModel = {
  row: ServerRow,
  candidates: WhosWatchingCandidate[],
  // Whether the server's sign-in list (and with it, Guest) is known yet.
  publicUsers: 'checking' | 'known' | 'unknown',
  /* Signs in as a candidate. A local account needs its credentials; without them nothing happens
     and this answers false, which is the view's cue to show the username and password form. */
  signInAs: (candidate: WhosWatchingCandidate, credentials?: LocalCredentials) => boolean,
  // The candidate being signed in as right now.
  signingInAs?: WhosWatchingCandidate,
  // Why the last sign-in from this panel failed; the panel stays open with it.
  failure?: GateFailure,
}

const sameCandidate = (a?: WhosWatchingCandidate, b?: WhosWatchingCandidate): boolean => {
  if (!a || !b || a.kind !== b.kind) {
    return false
  }

  return a.kind === 'local' || a.kind === 'guest'
    ? a.localUserId === (b as { localUserId: string }).localUserId
    : true
}

/*
 * "Who's watching" for one row. The candidates are the Cardinal account, the local accounts used
 * there from this browser, Guest when the server lists it, and a typed username and password.
 * Signing in goes through the runtime, which dials the server if it has not already.
 */
export default function useWhosWatching(runtime: CloudGateRuntime, row: ServerRow): WhosWatchingModel {
  const [fetched, setFetched] = useState<PublicUsersSummary | null | undefined>()
  const [chosen, setChosen] = useState<WhosWatchingCandidate>()

  /* The row's own check normally brings the sign-in list. A row whose check has not got that far
     yet, but whose server is already dialled, is asked directly. */
  const probe = row.publicUsers
  const known = probe !== undefined ? probe : fetched
  const origin = runtime.selected?.instanceId === row.instanceId ? runtime.live?.origin : undefined

  useEffect(() => {
    if (probe !== undefined || !origin) {
      return
    }

    const controller = new AbortController()
    fetchPublicUsers(origin, { app: runtime.app, signal: controller.signal })
      .then((summary) => { if (!controller.signal.aborted) setFetched(summary) })

    return () => controller.abort()
  }, [probe, origin, runtime.app])

  const candidates = whosWatchingCandidates({
    cloudSignedIn: runtime.session === 'signed-in',
    cloudName: runtime.cloudAccountName,
    remembered: recallServerUsers(row.instanceId),
    publicUsers: known,
  })

  const signInAs = (candidate: WhosWatchingCandidate, credentials?: LocalCredentials): boolean => {
    const identity: GateIdentity | undefined = identityFor(candidate, credentials)

    if (!identity) {
      return false
    }

    setChosen(candidate)
    runtime.connect(row.server, identity)
    return true
  }

  const mine = runtime.selected?.instanceId === row.instanceId && chosen !== undefined
  const busy = mine && (row.connection === 'dialing' || row.connection === 'signing-in')

  return {
    row,
    candidates,
    publicUsers: known === undefined ? (row.status === 'checking' ? 'checking' : 'unknown') : known === null ? 'unknown' : 'known',
    signInAs,
    signingInAs: busy ? candidates.find((candidate) => sameCandidate(candidate, chosen)) ?? chosen : undefined,
    failure: mine ? row.failure : undefined,
  }
}
