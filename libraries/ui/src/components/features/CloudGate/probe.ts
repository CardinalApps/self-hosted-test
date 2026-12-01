import { mediaServerAPI } from '@cardinalapps/topology/src/media-server/edge/mediaServerAPI'

// The Media Server endpoint that answers without a token, the same one the dial walk probes.
export const INSTANCE_PROBE_PATH = '/api/v1/instance'

/* The relay answers for the server it fronts, so a refusal on the way through is the relay's, not
   the Media Server's, and the user can only act on it by knowing which it was. */
export const RELAY_QUOTA_EXHAUSTED_STATUS = 402
export const RELAY_SESSION_LIMIT_STATUS = 429

export type ProbeFailureReason = 'relay-quota' | 'relay-limit' | 'unreachable'

export type MediaServerInstance = {
  instanceId?: string,
  serverName?: string,
  version?: string,
}

/* Deliberately one shape rather than a discriminated union: this package compiles without
   strictNullChecks, where narrowing on a boolean discriminant does not happen. */
export type ProbeOutcome = {
  ok: boolean,
  instance?: MediaServerInstance,
  reason?: ProbeFailureReason,
}

export const classifyProbeStatus = (status: number): ProbeFailureReason | null => {
  if (status === RELAY_QUOTA_EXHAUSTED_STATUS) return 'relay-quota'
  if (status === RELAY_SESSION_LIMIT_STATUS) return 'relay-limit'
  return status >= 200 && status < 300 ? null : 'unreachable'
}

/*
 * Confirms the resolved connection actually carries traffic before the app commits to it. The dial
 * walk already proved any direct candidate, but a relay URL is handed over untested and is where
 * metering refusals surface — so this runs on both paths and the caller gets one answer either way.
 * The relay admits nothing without the cloud token, which mediaServerAPI carries; a bare fetch
 * here reads every relayed server as offline.
 */
export const probeMediaServerOrigin = async (
  origin: string,
  fetchImpl: typeof mediaServerAPI = mediaServerAPI,
  // Caps a probe of an origin nothing has vouched for. Without one, an address that drops packets
  // rather than refusing them holds the probe for as long as the browser is willing to wait.
  timeoutMs?: number,
  // Cancels the probe from outside, as an unmounted list does with the rows it was still checking.
  signal?: AbortSignal,
): Promise<ProbeOutcome> => {
  let response: Response

  const controller = timeoutMs || signal ? new AbortController() : undefined
  const abort = () => controller?.abort()
  const timer = controller && timeoutMs ? setTimeout(abort, timeoutMs) : undefined
  signal?.addEventListener('abort', abort)

  if (signal?.aborted) {
    abort()
  }

  try {
    response = await fetchImpl(
      `${origin}${INSTANCE_PROBE_PATH}`,
      ...(controller ? [{ signal: controller.signal }] : []),
    )
  } catch {
    return { ok: false, reason: 'unreachable' }
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', abort)
  }

  const failure = classifyProbeStatus(response.status)

  if (failure) {
    return { ok: false, reason: failure }
  }

  try {
    return { ok: true, instance: await response.json() as MediaServerInstance }
  } catch {
    return { ok: true, instance: {} }
  }
}
