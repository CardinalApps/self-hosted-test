import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js'

import type { MediaServerClient } from '../http/client'

import {
  PLAYBACK_QUEUES_PATH,
  queueIdError,
  summarizeQueue,
  summarizeQueueItem,
  unwrapPage,
  type PlaybackQueue,
  type PlaybackQueueItem,
} from './playbackQueue'
import { errorResult, jsonResult, toToolError } from './result'

export const ITEMS_PAGE_SIZE = 100

export const getPlaybackQueueDescription =
  'Read one playback queue by its id. With includeItems it also returns the first ' +
  `${ITEMS_PAGE_SIZE} tracks in play order along with the queue's total item count, so a ` +
  'longer queue is reported truncated rather than in full. Read only.'

export interface GetPlaybackQueueInput {
  id: string
  includeItems?: boolean
}

export async function getPlaybackQueue(
  client: MediaServerClient,
  { id, includeItems = false }: GetPlaybackQueueInput,
): Promise<CallToolResult> {
  const invalid = queueIdError(id)
  if (invalid) return errorResult(invalid)

  const path = `${PLAYBACK_QUEUES_PATH}/${encodeURIComponent(id)}`

  try {
    const queue = await client.get<PlaybackQueue>(path)

    if (!includeItems) return jsonResult({ queue: summarizeQueue(queue) })

    // The items endpoint returns a window around one item rather than a page, and
    // ignores take/skip. Anchored on the first item, `leading` is what widens it.
    const query = new URLSearchParams({
      leading: String(ITEMS_PAGE_SIZE - 1),
      includeCurrentItemInReturn: 'true',
    })
    const [rows, itemsTotal] = unwrapPage<PlaybackQueueItem>(
      await client.get(`${path}/items?${query}`),
    )

    return jsonResult({
      queue: summarizeQueue(queue),
      itemsTotal,
      items: rows.map(summarizeQueueItem),
    })
  } catch (error) {
    return toToolError(error)
  }
}
