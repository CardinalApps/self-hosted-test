import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js'

import type { MediaServerClient } from '../http/client'
import { MediaServerError } from '../http/errors'

import { errorResult, jsonResult } from './result'

export const getRemoteAccessStatusDescription =
  'Get the Remote Access picture for this server: whether it is enabled and connected to the ' +
  'Remote Access Server, its vanity hostnames and certificate state, and whether UPnP has ' +
  'mapped a port for it on the router.'

interface Probe {
  key: 'connect' | 'vanity' | 'portMapper'
  path: string
}

const PROBES: Probe[] = [
  { key: 'connect', path: '/api/v1/connect/status' },
  { key: 'vanity', path: '/api/v1/connect/vanity' },
  { key: 'portMapper', path: '/api/v1/port-mapper/status' },
]

interface Attempt {
  probe: Probe
  value?: unknown
  error?: unknown
}

async function attempt(client: MediaServerClient, probe: Probe): Promise<Attempt> {
  try {
    return { probe, value: await client.get(probe.path) }
  } catch (error) {
    return { probe, error }
  }
}

export async function getRemoteAccessStatus(client: MediaServerClient): Promise<CallToolResult> {
  const attempts = await Promise.all(PROBES.map((probe) => attempt(client, probe)))

  const unreachable = attempts.filter((entry) =>
    entry.error instanceof MediaServerError && entry.error.kind === 'unreachable')

  if (unreachable.length === attempts.length) {
    return errorResult((unreachable[0].error as MediaServerError).message)
  }

  const result: Record<string, unknown> = {}

  for (const entry of attempts) {
    result[entry.probe.key] = entry.error === undefined
      ? entry.value
      : { error: entry.error instanceof Error ? entry.error.message : String(entry.error) }
  }

  return jsonResult(result)
}
