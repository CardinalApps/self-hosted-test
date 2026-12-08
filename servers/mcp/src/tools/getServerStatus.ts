import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js'

import type { MediaServerClient } from '../http/client'
import { MediaServerError } from '../http/errors'

import { errorResult, jsonResult } from './result'

export const getServerStatusDescription =
  'Get an overall picture of the Media Server: whether it is up and finished its first-run ' +
  'setup, which instance it is, the versions it is running, whether an update is available, ' +
  'and its release channel. Most of this needs no authentication, so it also works as a ' +
  'connectivity check when the access token is not working.'

const REJECTED_TOKEN_NOTE =
  'The access token was rejected, so only the parts of the status that need no ' +
  'authentication could be read. The server itself is reachable and running.'

interface Probe {
  key: string
  path: string
  /** False when the endpoint itself needs no token, so it can be retried anonymously. */
  needsToken: boolean
}

const PROBES: Probe[] = [
  { key: 'health', path: '/api/v1/health', needsToken: false },
  { key: 'instance', path: '/api/v1/instance', needsToken: false },
  { key: 'versions', path: '/api/v1/versions', needsToken: true },
  { key: 'updates', path: '/api/v1/updates', needsToken: false },
  { key: 'releaseChannels', path: '/api/v1/release-channels', needsToken: false },
]

interface Attempt {
  probe: Probe
  value?: unknown
  error?: unknown
}

async function attempt(
  client: MediaServerClient,
  probe: Probe,
  anonymous: boolean,
): Promise<Attempt> {
  try {
    return { probe, value: await client.get(probe.path, { anonymous }) }
  } catch (error) {
    return { probe, error }
  }
}

const isRejectedToken = (attempted: Attempt) =>
  attempted.error instanceof MediaServerError && attempted.error.kind === 'unauthorized'

export async function getServerStatus(client: MediaServerClient): Promise<CallToolResult> {
  let attempts = await Promise.all(PROBES.map((probe) => attempt(client, probe, false)))

  const unreachable = attempts.filter((entry) =>
    entry.error instanceof MediaServerError && entry.error.kind === 'unreachable')

  if (unreachable.length === attempts.length) {
    return errorResult((unreachable[0].error as MediaServerError).message)
  }

  const tokenRejected = attempts.some(isRejectedToken)

  if (tokenRejected) {
    attempts = await Promise.all(attempts.map((entry) =>
      !entry.probe.needsToken && isRejectedToken(entry)
        ? attempt(client, entry.probe, true)
        : entry))
  }

  const endpoints: Record<string, unknown> = {}
  const notes = new Set<string>()

  for (const entry of attempts) {
    if (entry.error === undefined) {
      endpoints[entry.probe.key] = entry.value
      continue
    }

    const error = entry.error
    endpoints[entry.probe.key] = {
      error: error instanceof Error ? error.message : String(error),
    }
  }

  if (tokenRejected) notes.add(REJECTED_TOKEN_NOTE)

  return jsonResult({
    baseUrl: client.baseUrl,
    reachable: true,
    tokenAccepted: tokenRejected ? false : true,
    notes: [...notes],
    endpoints,
  })
}
