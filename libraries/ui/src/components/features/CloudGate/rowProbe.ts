import { negotiateConnection } from '@cardinalapps/remote-access/src/negotiate'
import type { ConnectionPlan } from '@cardinalapps/remote-access/src/negotiate'
import {
  DEFAULT_CANDIDATE_TIMEOUT_MS,
  queryLocalNetworkAccess,
  resolveConnection,
} from '@cardinalapps/remote-access/src/resolve'
import type { ResolvedConnection } from '@cardinalapps/remote-access/src/resolve'
import { ServerNotFoundError } from '@cardinalapps/remote-access/src/errors'
import { DEMO_MEDIA_SERVER } from '@cardinalapps/topology/src/media-server/demo'

import { probeMediaServerOrigin } from './probe'
import type { ProbeOutcome } from './probe'
import { fetchPublicUsers } from './publicUsers'
import type { PublicUsersSummary } from './publicUsers'
import type { CloudServerOption } from './servers'

/*
 * A row's live status, as near to Fire TV's set as a browser can know it. `on-this-network` is a
 * LAN candidate answering; `reachable` a direct WAN one, or the demo; `remote-access` the relay.
 * `offline` is the matchmaker saying the server is not connected to it, where `not-responding` is
 * the server connected but nothing it offered answering. `unknown` is the matchmaker not answering.
 */
export type ServerRowStatus =
  | 'checking'
  | 'on-this-network'
  | 'reachable'
  | 'remote-access'
  | 'relay-quota'
  | 'relay-limit'
  | 'offline'
  | 'not-responding'
  | 'no-remote-access'
  | 'unknown'

export type RowProbe = {
  status: ServerRowStatus,
  // Where the row answered, and over which path; only set when it did.
  origin?: string,
  path?: 'direct' | 'relay',
  // The name the server gives itself, which is fresher than the account's copy of it.
  serverName?: string,
  // The server's sign-in list: undefined when it was not asked, null when it did not answer.
  publicUsers?: PublicUsersSummary | null,
}

export type RowProbeDeps = {
  negotiate: (instanceId: string, signal: AbortSignal) => Promise<ConnectionPlan>,
  walk: (plan: ConnectionPlan, signal: AbortSignal) => Promise<ResolvedConnection>,
  probe: (origin: string, signal: AbortSignal) => Promise<ProbeOutcome>,
  publicUsers: (origin: string, signal: AbortSignal) => Promise<PublicUsersSummary | null>,
}

// How many rows are checked at once. Each check is a matchmaker call, a walk and two requests.
export const ROW_PROBE_CONCURRENCY = 3

// One request's budget, the same a walk gives a candidate.
export const ROW_STEP_TIMEOUT_MS = DEFAULT_CANDIDATE_TIMEOUT_MS

// A whole walk's budget, past which the row reads as not responding rather than holding "Checking".
export const ROW_WALK_DEADLINE_MS = 3 * DEFAULT_CANDIDATE_TIMEOUT_MS

const throwIfAborted = (signal: AbortSignal) => {
  if (signal.aborted) {
    throw new DOMException('The row check was cancelled.', 'AbortError')
  }
}

const answered = async (
  origin: string,
  path: 'direct' | 'relay',
  status: ServerRowStatus,
  deps: RowProbeDeps,
  signal: AbortSignal,
): Promise<RowProbe> => {
  const probe = await deps.probe(origin, signal)
  throwIfAborted(signal)

  if (!probe.ok) {
    return { status: probe.reason === 'unreachable' ? 'not-responding' : probe.reason }
  }

  const publicUsers = await deps.publicUsers(origin, signal)
  throwIfAborted(signal)

  return { status, origin, path, serverName: probe.instance?.serverName || undefined, publicUsers }
}

/*
 * Checks one row the way connecting to it would, short of signing in: ask the matchmaker, walk what
 * it offers, and probe whatever answered. The sign-in list comes along for the Guest Account and the
 * owner's name. Rejects only when cancelled; every other outcome is a status.
 */
export const probeServerRow = async (
  server: CloudServerOption,
  deps: RowProbeDeps,
  signal: AbortSignal,
): Promise<RowProbe> => {
  throwIfAborted(signal)

  if (server.demo) {
    return answered(DEMO_MEDIA_SERVER.origin, 'direct', 'reachable', deps, signal)
  }

  if (!server.connectable) {
    return { status: 'no-remote-access' }
  }

  let plan: ConnectionPlan

  try {
    plan = await deps.negotiate(server.instanceId, signal)
  } catch (error) {
    throwIfAborted(signal)
    return { status: error instanceof ServerNotFoundError ? 'no-remote-access' : 'unknown' }
  }

  throwIfAborted(signal)

  if (plan.kind === 'offline') {
    return { status: 'offline' }
  }

  const resolved = await deps.walk(plan, signal).catch((): ResolvedConnection => ({ kind: 'offline', attemptedAt: Date.now() }))
  throwIfAborted(signal)

  if (resolved.kind === 'offline') {
    return { status: 'not-responding' }
  }

  if (resolved.kind === 'relay') {
    return answered(resolved.origin, 'relay', 'remote-access', deps, signal)
  }

  return answered(resolved.origin, 'direct', resolved.candidate.kind === 'lan' ? 'on-this-network' : 'reachable', deps, signal)
}

/* A list is no place to ask for local network access: the browser's prompt would come up for a
   row nobody chose. A LAN candidate is tried only where that access was already granted. */
const localNetworkWithoutPrompting = async () => {
  const state = await queryLocalNetworkAccess()
  return state === 'prompt' ? 'denied' : state
}

export const defaultRowProbeDeps = ({ matchmakerUrl, app }: { matchmakerUrl: string, app?: string }): RowProbeDeps => ({
  negotiate: (instanceId, signal) => {
    const controller = new AbortController()
    const abort = () => controller.abort()
    const timer = setTimeout(abort, ROW_STEP_TIMEOUT_MS)
    signal.addEventListener('abort', abort)

    /* negotiateConnection owns the matchmaker URL and takes an injected fetch; the matchmaker
       admits unauthenticated callers, so there is no token for a topology fetcher to carry. */
    // eslint-disable-next-line no-restricted-globals
    const fetchWithSignal = ((input, init) => fetch(input, { ...init, signal: controller.signal })) as typeof fetch

    return negotiateConnection(matchmakerUrl, instanceId, fetchWithSignal).finally(() => {
      clearTimeout(timer)
      signal.removeEventListener('abort', abort)
    })
  },
  walk: (plan, signal) => resolveConnection(plan, {
    signal,
    candidateTimeoutMs: ROW_STEP_TIMEOUT_MS,
    deadlineMs: ROW_WALK_DEADLINE_MS,
    localNetworkAccess: localNetworkWithoutPrompting,
  }),
  probe: (origin, signal) => probeMediaServerOrigin(origin, undefined, ROW_STEP_TIMEOUT_MS, signal),
  publicUsers: (origin, signal) => fetchPublicUsers(origin, { app, signal, timeoutMs: ROW_STEP_TIMEOUT_MS }),
})

/*
 * Runs `task` over `items` with at most `limit` in flight, in order. A task's failure is its own:
 * the rest still run. Stops starting new ones once `signal` aborts.
 */
export const runLimited = async <T>(
  items: T[],
  limit: number,
  task: (item: T) => Promise<unknown>,
  signal?: AbortSignal,
): Promise<void> => {
  let next = 0

  const worker = async () => {
    while (next < items.length && !signal?.aborted) {
      const item = items[next]
      next += 1
      await task(item).catch(() => undefined)
    }
  }

  await Promise.all(Array.from({ length: Math.min(Math.max(limit, 1), items.length) }, worker))
}
