import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js'

import type { MediaServerClient } from '../http/client'
import { MediaServerError } from '../http/errors'

import { errorResult, jsonResult } from './result'

export const getIndexStatusDescription =
  'Get the current picture of the media indexer: whether it is idle, indexing, or paused, ' +
  'the file counts it has indexed by media type, and the directories it is configured to scan.'

interface Probe {
  key: 'state' | 'counts' | 'directories'
  path: string
}

const PROBES: Probe[] = [
  { key: 'state', path: '/api/v1/index/state' },
  { key: 'counts', path: '/api/v1/index/counts' },
  { key: 'directories', path: '/api/v1/index/directories' },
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

export async function getIndexStatus(client: MediaServerClient): Promise<CallToolResult> {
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
