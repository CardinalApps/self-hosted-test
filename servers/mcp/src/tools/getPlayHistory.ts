import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js'

import type { components } from '../generated/mediaApi'
import type { MediaServerClient } from '../http/client'

import { buildQuery } from './query'
import { jsonResult, toToolError } from './result'

export const getPlayHistoryDescription =
  'Get the token owner\'s music playback history, newest first by default. Each entry is one ' +
  'play of one track, with its playback progress. Paging only — the server always sorts by ' +
  'when the entry was created.'

export interface GetPlayHistoryInput {
  take?: number
  skip?: number
  order?: 'ASC' | 'DESC'
}

type MusicHistory = components['schemas']['MusicHistory']
type HistoryResponse = [MusicHistory[], number]

export async function getPlayHistory(
  client: MediaServerClient,
  input: GetPlayHistoryInput,
): Promise<CallToolResult> {
  const query = buildQuery({ take: input.take, skip: input.skip, order: input.order })

  try {
    const [history, total] = await client.get<HistoryResponse>(`/api/v1/music/history${query}`)
    return jsonResult({ history, total })
  } catch (error) {
    return toToolError(error)
  }
}
