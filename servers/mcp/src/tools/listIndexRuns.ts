import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js'

import type { components } from '../generated/mediaApi'
import type { MediaServerClient } from '../http/client'

import { buildQuery } from './query'
import { jsonResult, toToolError } from './result'

export const listIndexRunsDescription =
  'List past and in-progress indexing runs, newest first. Paging only — the server has no ' +
  'way to filter runs by state, so fetch a page and inspect each run\'s status yourself.'

export interface ListIndexRunsInput {
  take?: number
  skip?: number
  order?: 'ASC' | 'DESC'
}

/**
 * The server augments each Run row with per-run event counts before returning
 * it; the OpenAPI schema only documents the base Run fields.
 */
type IndexRun = components['schemas']['Run'] & {
  indexed: number
  deleted: number
  skipped: number
}

type ListRunsResponse = [IndexRun[], number]

export async function listIndexRuns(
  client: MediaServerClient,
  input: ListIndexRunsInput,
): Promise<CallToolResult> {
  const query = buildQuery({ take: input.take, skip: input.skip, order: input.order })

  try {
    const [runs, total] = await client.get<ListRunsResponse>(`/api/v1/index/runs${query}`)
    return jsonResult({ runs, total })
  } catch (error) {
    return toToolError(error)
  }
}
