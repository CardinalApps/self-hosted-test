import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js'

import type { MediaServerClient } from '../http/client'

import { buildQuery } from './query'
import { jsonResult, toToolError } from './result'

export const getIndexRunLogsDescription =
  'Get the event log for one indexing run: files found, updated, or errored during that run, ' +
  'oldest first. Requires the runId from list_index_runs or get_index_status.'

export interface GetIndexRunLogsInput {
  runId: string
  take?: number
  skip?: number
}

/** Not documented in the OpenAPI spec at all; shaped from the RunLog entity. */
interface IndexRunLog {
  id: number
  createdAt: string
  updatedAt: string
  event: string
  filePath: string | null
  mediaType: string | null
  diff: Record<string, { from: string | null, to: string | null }> | null
  details: Record<string, unknown> | null
}

type RunLogsResponse = [IndexRunLog[], number]

export async function getIndexRunLogs(
  client: MediaServerClient,
  input: GetIndexRunLogsInput,
): Promise<CallToolResult> {
  const query = buildQuery({ runId: input.runId, take: input.take, skip: input.skip })

  try {
    const [logs, total] = await client.get<RunLogsResponse>(`/api/v1/index/run/logs${query}`)
    return jsonResult({ logs, total })
  } catch (error) {
    return toToolError(error)
  }
}
