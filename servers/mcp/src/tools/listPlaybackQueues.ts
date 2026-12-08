import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js'

import type { MediaServerClient } from '../http/client'

import {
  PLAYBACK_QUEUES_PATH,
  summarizeQueue,
  unwrapPage,
  type PlaybackQueue,
} from './playbackQueue'
import { jsonResult, toToolError } from './result'

export const listPlaybackQueuesDescription =
  'List the playback queues on this server, newest first, with the total so the rest can be ' +
  'paged through. Each entry says what kind of queue it is and what it was seeded from, but ' +
  'not what is in it — call get_playback_queue for that. Read only.'

export const DEFAULT_TAKE = 12

export interface ListPlaybackQueuesInput {
  take?: number
  skip?: number
  order?: 'ASC' | 'DESC'
}

export async function listPlaybackQueues(
  client: MediaServerClient,
  { take = DEFAULT_TAKE, skip = 0, order = 'DESC' }: ListPlaybackQueuesInput,
): Promise<CallToolResult> {
  const query = new URLSearchParams({
    take: String(take),
    skip: String(skip),
    order,
  })

  try {
    const [rows, total] = unwrapPage<PlaybackQueue>(
      await client.get(`${PLAYBACK_QUEUES_PATH}?${query}`),
    )

    return jsonResult({ total, take, skip, queues: rows.map(summarizeQueue) })
  } catch (error) {
    return toToolError(error)
  }
}
