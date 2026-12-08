import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js'

import type { MediaServerClient } from '../http/client'
import { MediaServerError } from '../http/errors'

import {
  PLAYBACK_QUEUES_PATH,
  queueIdError,
  summarizeQueueItem,
  type PlaybackQueueItem,
} from './playbackQueue'
import { errorResult, jsonResult } from './result'

export const MAX_BATCHES = 5

export const extendPlaybackQueueDescription = [
  'Add more tracks to the end of a dynamic playback queue by asking its generator for',
  'another batch. The tracks are appended for real and the user sees them on every device,',
  'so this is not reversible from here — the only way back is to remove the items in an app.',
  `The count is how many batches to ask for (1 to ${MAX_BATCHES}, default 1), not how many`,
  'tracks: the server decides how large a batch is, and the answer reports how many tracks',
  'were actually added. A finite queue simply stops producing when its material runs out.',
  'Static queues cannot be extended this way, because they play only what they were created',
  'with.',
].join(' ')

export interface ExtendPlaybackQueueInput {
  id: string
  count?: number
}

function countError(count: number): string | undefined {
  if (!Number.isInteger(count) || count < 1 || count > MAX_BATCHES) {
    return `count must be a whole number of batches between 1 and ${MAX_BATCHES}, but ${count} was given.`
  }
  return undefined
}

export async function extendPlaybackQueue(
  client: MediaServerClient,
  { id, count = 1 }: ExtendPlaybackQueueInput,
): Promise<CallToolResult> {
  const invalid = queueIdError(id) ?? countError(count)
  if (invalid) return errorResult(invalid)

  const path = `${PLAYBACK_QUEUES_PATH}/${encodeURIComponent(id)}/extend`
  const added: PlaybackQueueItem[] = []
  let batches = 0
  let exhausted = false

  for (let batch = 0; batch < count; batch++) {
    let items: PlaybackQueueItem[]

    try {
      items = (await client.post<PlaybackQueueItem[]>(path, {})) ?? []
    } catch (error) {
      const reason = error instanceof MediaServerError || error instanceof Error
        ? error.message
        : String(error)

      // Earlier batches are already written, so say what landed before the failure.
      return errorResult(
        `Extending the queue stopped after adding ${added.length} item(s) across ` +
        `${batches} batch(es). ${reason}`,
      )
    }

    batches++

    if (!items.length) {
      exhausted = true
      break
    }

    added.push(...items)
  }

  return jsonResult({
    queueId: id,
    batches,
    added: added.length,
    exhausted,
    items: added.map(summarizeQueueItem),
  })
}
