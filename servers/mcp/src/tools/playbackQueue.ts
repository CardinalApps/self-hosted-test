import type { components } from '../generated/mediaApi'

export const PLAYBACK_QUEUES_PATH = '/api/v1/playback-queues'

export type PlaybackQueue = components['schemas']['PlaybackQueue']
export type PlaybackQueueItem = components['schemas']['PlaybackQueueItem']

export type QueueType = components['schemas']['CreatePlaybackQueueDto']['type']
export type DynamicQueueType = NonNullable<
  components['schemas']['CreatePlaybackQueueDto']['dynamicType']
>
export type SeedMediaType = NonNullable<
  components['schemas']['CreatePlaybackQueueDto']['seedMediaType']
>

export const QUEUE_TYPES = ['static', 'dynamic'] as const
export const DYNAMIC_QUEUE_TYPES = [
  'true_shuffle',
  'house_mix',
  'encore',
  'undertow',
  'fresh_music',
  'fresh_release',
] as const
export const SEED_MEDIA_TYPES = ['music_release', 'music_artist'] as const

/**
 * The generated types leave the members of `libraries` and `staticItems` open,
 * because the Media Server's spec describes them only as objects. These are the
 * shapes it actually reads.
 */
export interface LibraryRef {
  libraryId: string
}

export interface StaticItemRef {
  mediaType: string
  mediaId: string
}

/** The query endpoints answer with a [rows, total] tuple. */
export function unwrapPage<T>(body: unknown): [T[], number] {
  if (Array.isArray(body) && Array.isArray(body[0])) {
    return [body[0] as T[], typeof body[1] === 'number' ? body[1] : (body[0] as T[]).length]
  }
  if (Array.isArray(body)) return [body as T[], body.length]
  return [[], 0]
}

/**
 * A queue carries its owning user, and the user entity carries a password hash,
 * so queues are never handed back whole.
 */
export function summarizeQueue(queue: PlaybackQueue) {
  return {
    queueId: queue?.queueId ?? null,
    type: queue?.type ?? null,
    dynamicType: queue?.dynamicType ?? null,
    seedMediaType: queue?.seedMediaType ?? null,
    seedMediaId: queue?.seedMediaId ?? null,
    libraries: (queue?.libraries ?? []).map((library) => ({
      libraryId: library?.libraryId ?? null,
      name: library?.name ?? null,
    })),
    itemCount: Array.isArray(queue?.items) ? queue.items.length : null,
    createdAt: queue?.createdAt ?? null,
    updatedAt: queue?.updatedAt ?? null,
  }
}

/** Each item points back at its own queue; only the media reference is useful. */
export function summarizeQueueItem(item: PlaybackQueueItem) {
  return {
    queueItemId: item?.queueItemId ?? null,
    mediaType: item?.mediaType ?? null,
    mediaId: item?.mediaId ?? null,
    position: item?.position ?? null,
  }
}

export function queueIdError(id: string): string | undefined {
  if (!id.trim()) {
    return 'A queue id is required. Call list_playback_queues to find one.'
  }
  return undefined
}
