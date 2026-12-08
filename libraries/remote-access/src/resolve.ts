import { ConnectionPlan, DirectCandidate } from './negotiate'

/*
 * The Media Server's public instance endpoint. It answers unauthenticated, which is what makes it
 * dialable from a browser before any token exists. `/api/ping` cannot stand in: it is gated on an
 * HMAC probe signature and 404s without one.
 */
export const DIRECT_PROBE_PATH = '/api/v1/instance'

// Long enough for a LAN round trip on a slow link, short enough that a dead candidate barely delays the walk.
export const DEFAULT_CANDIDATE_TIMEOUT_MS = 2000

export const DEFAULT_DIRECT_RETRY_INTERVAL_MS = 5 * 60 * 1000

/*
 * How long a LAN candidate may take while the browser asks the user whether the page may reach
 * devices on the local network. Chrome holds the first such fetch until the prompt is answered, so
 * the ordinary candidate budget would read every unanswered prompt as a dead candidate.
 */
export const DEFAULT_LOCAL_NETWORK_PROMPT_TIMEOUT_MS = 60 * 1000

export type LocalNetworkAccessState = 'granted' | 'prompt' | 'denied' | 'unsupported'

type PermissionsLike = {
  query?: (descriptor: { name: string }) => Promise<{ state: string }>,
}

/*
 * Chrome (138 and later) gates a public page's requests to private addresses behind a per-site
 * permission and reports its state through the Permissions API. A browser without the gate, and a
 * runtime with no Permissions API at all, answers `unsupported`, which the walk treats as granted.
 */
export async function queryLocalNetworkAccess(): Promise<LocalNetworkAccessState> {
  try {
    const permissions = (globalThis as { navigator?: { permissions?: PermissionsLike } }).navigator?.permissions

    if (typeof permissions?.query !== 'function') return 'unsupported'

    const { state } = await permissions.query({ name: 'local-network-access' })

    return state === 'granted' || state === 'prompt' || state === 'denied' ? state : 'unsupported'
  } catch {
    return 'unsupported'
  }
}

/*
 * The connection a client should actually use, after the plan's candidates have been dialed.
 * `origin` is a base URL to prefix onto API paths — for a direct hit it is the candidate's origin,
 * for the relay it is whatever the matchmaker advertised, which carries a per-instance path prefix.
 */
export type ResolvedConnection =
  | { kind: 'direct', origin: string, candidate: DirectCandidate, attemptedAt: number }
  | { kind: 'relay', origin: string, attemptedAt: number }
  | { kind: 'offline', attemptedAt: number }

export interface ResolveConnectionOptions {
  fetchImpl?: typeof fetch
  // Per-candidate probe budget; a candidate that outlasts it is aborted and the walk moves on.
  candidateTimeoutMs?: number
  // Optional ceiling on the whole walk. Once spent, remaining candidates are skipped and the relay stands in.
  deadlineMs?: number
  signal?: AbortSignal
  // Reports whether the page may reach the local network; defaults to the browser's Permissions API.
  localNetworkAccess?: () => Promise<LocalNetworkAccessState>
  // Budget for a LAN candidate while that permission is still being asked for.
  localNetworkPromptTimeoutMs?: number
}

/*
 * Walks a ConnectionPlan's candidates in order and reports the first one that answers, falling back
 * to the relay and then to offline. Candidates are dialed sequentially because their order encodes
 * preference (LAN before WAN) — racing them would hand back whichever answers first, not the best
 * one. Holds no state: a caller whose connection dies mid-session just calls again.
 */
export async function resolveConnection(
  plan: ConnectionPlan,
  opts: ResolveConnectionOptions = {},
): Promise<ResolvedConnection> {
  const {
    fetchImpl = fetch,
    candidateTimeoutMs = DEFAULT_CANDIDATE_TIMEOUT_MS,
    deadlineMs,
    signal,
    localNetworkAccess = queryLocalNetworkAccess,
    localNetworkPromptTimeoutMs = DEFAULT_LOCAL_NETWORK_PROMPT_TIMEOUT_MS,
  } = opts

  const attemptedAt = Date.now()
  throwIfAborted(signal)

  if (plan.kind === 'offline') {
    return { kind: 'offline', attemptedAt }
  }

  if (plan.kind === 'relay') {
    return { kind: 'relay', origin: plan.url, attemptedAt }
  }

  const deadlineAt = deadlineMs === undefined ? null : attemptedAt + deadlineMs
  // Asked once, on the first LAN candidate; WAN and relay paths never touch the local network.
  let localNetwork: LocalNetworkAccessState | null = null

  for (const candidate of plan.candidates) {
    throwIfAborted(signal)

    if (candidate.kind === 'lan') {
      if (localNetwork === null) localNetwork = await localNetworkAccess()
      // The user has already said no; dialing would only fail slowly.
      if (localNetwork === 'denied') continue
    }

    /* A pending permission prompt is the user being asked a question, so it gets its own budget and
       the walk's deadline does not cut it short — an unanswered prompt must not read as a dead LAN. */
    const prompting = candidate.kind === 'lan' && localNetwork === 'prompt'
    const timeoutMs = prompting ? localNetworkPromptTimeoutMs : candidateTimeoutMs
    const budgetMs = deadlineAt === null || prompting
      ? timeoutMs
      : Math.min(timeoutMs, deadlineAt - Date.now())

    if (budgetMs <= 0) break

    if (await probeCandidate(candidate, fetchImpl, budgetMs, signal)) {
      return { kind: 'direct', origin: candidate.url, candidate, attemptedAt }
    }
  }

  // A candidate rejecting because the caller aborted is not a failed candidate.
  throwIfAborted(signal)

  return plan.fallbackRelayUrl
    ? { kind: 'relay', origin: plan.fallbackRelayUrl, attemptedAt }
    : { kind: 'offline', attemptedAt }
}

/*
 * Whether a client parked on the relay should spend another dial walk looking for a direct path.
 * Relay bytes are metered, so callers poll this on their own cadence rather than re-walking on
 * every request; `lastAttempt` is the `attemptedAt` of the result they are sitting on.
 */
export function shouldRetryDirect(
  lastAttempt: number | null | undefined,
  intervalMs: number = DEFAULT_DIRECT_RETRY_INTERVAL_MS,
  now: number = Date.now(),
): boolean {
  if (typeof lastAttempt !== 'number' || !Number.isFinite(lastAttempt)) return true
  return now - lastAttempt >= intervalMs
}

/*
 * One dial attempt. Any failure — connection refused, TLS rejection, a non-2xx body, the timeout
 * firing — is just a dead candidate; only a caller abort is allowed to escape, and it does so via
 * the signal check in the walk rather than as a thrown probe error.
 */
async function probeCandidate(
  candidate: DirectCandidate,
  fetchImpl: typeof fetch,
  timeoutMs: number,
  signal?: AbortSignal,
): Promise<boolean> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  const forwardAbort = () => controller.abort(signal?.reason)
  signal?.addEventListener('abort', forwardAbort)

  try {
    const response = await fetchImpl(`${candidate.url}${DIRECT_PROBE_PATH}`, { signal: controller.signal })
    return response.ok
  } catch {
    return false
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', forwardAbort)
  }
}

function throwIfAborted(signal?: AbortSignal): void {
  if (!signal?.aborted) return
  throw signal.reason ?? new Error('resolveConnection was aborted')
}
