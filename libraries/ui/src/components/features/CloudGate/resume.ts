import { DEFAULT_CANDIDATE_TIMEOUT_MS } from '@cardinalapps/remote-access/src/resolve'

import type { LastConnection } from './memory'
import type { MediaServerInstance } from './probe'

/*
 * How long the remembered origin gets to answer before the gate stops waiting on it. The same
 * budget the dial walk gives a candidate, for the same reason: nothing has vouched for this
 * address today, and a blank screen is the cost of waiting on one that will never answer.
 */
export const RESUME_PROBE_TIMEOUT_MS = DEFAULT_CANDIDATE_TIMEOUT_MS

/*
 * How much of the entry walk last time's connection lets the gate skip.
 *
 * `app` hands the app over before a single request has been made: the origin is pointed at the
 * remembered server and the session that is already in storage is the one the app will use.
 * `connect` still has to open a session, but it opens it against the remembered origin rather than
 * paying for a server list and a dial walk to arrive at the same URL.
 */
export type ResumeMode = 'app' | 'connect'

export type GateResume = LastConnection & { mode: ResumeMode }

export type ResumeChecks = {
  // A cloud-linked account's every request carries the cloud token, so no token is no resume.
  cloudTokenPresent: boolean,
  sessionLivesOn: (instanceId: string) => boolean,
  // Whether this app offers the demo, which needs no cloud token.
  demoAvailable?: boolean,
}

/*
 * What the gate can do with what it remembers, decided before anything is rendered or fetched.
 * Everything it reads is local, which is the point: the first paint cannot wait on the network.
 * Both modes are a guess — the origin may have moved, the server may be off — so the caller
 * confirms in the background and drops back to the gate if the guess was wrong.
 */
export const planResume = (
  remembered: LastConnection | null,
  { cloudTokenPresent, sessionLivesOn, demoAvailable = false }: ResumeChecks,
): GateResume | undefined => {
  if (!remembered || !(remembered.demo ? demoAvailable : cloudTokenPresent)) {
    return undefined
  }

  return { ...remembered, mode: sessionLivesOn(remembered.instanceId) ? 'app' : 'connect' }
}

/*
 * Whether the server that answered the probe is the one the gate went looking for. A remembered
 * LAN address outlives the DHCP lease that pointed it at that server, and the next box to hold it
 * answers the public probe perfectly well. A server that does not name itself is taken at its word.
 */
export const probeAnswersFor = (instanceId: string, instance?: MediaServerInstance): boolean =>
  !instance?.instanceId || instance.instanceId === instanceId
