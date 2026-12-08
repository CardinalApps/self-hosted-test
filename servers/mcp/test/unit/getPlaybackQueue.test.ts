import { describe, expect, it, jest } from '@jest/globals'

import { createMediaServerClient } from '../../src/http/client'
import { ITEMS_PAGE_SIZE, getPlaybackQueue } from '../../src/tools/getPlaybackQueue'
import { QUEUE, QUEUE_ITEM } from '../helpers/playbackQueueFixtures'
import { CONFIG, stubFetch } from '../helpers/stubFetch'

const QUEUE_PATH = '/api/v1/playback-queues/queue-1'
const ITEMS_PATH = '/api/v1/playback-queues/queue-1/items'

function textOf(result: { content: Array<{ type: string, text?: string }> }) {
  return result.content.map((part) => part.text ?? '').join('\n')
}

describe('getPlaybackQueue', () => {
  it('reads one queue without fetching its items', async () => {
    const fetchImpl = jest.fn(stubFetch({ [QUEUE_PATH]: { body: QUEUE } }))
    const client = createMediaServerClient(CONFIG, fetchImpl as unknown as typeof fetch)

    const result = await getPlaybackQueue(client, { id: 'queue-1' })

    expect(result.isError).toBeFalsy()
    expect(JSON.parse(textOf(result))).toMatchObject({
      queue: { queueId: 'queue-1', type: 'dynamic', itemCount: 2 },
    })
    expect(JSON.parse(textOf(result)).items).toBeUndefined()
    expect(fetchImpl).toHaveBeenCalledTimes(1)
  })

  it('fans out to the items endpoint when items are asked for', async () => {
    const fetchImpl = jest.fn(stubFetch({
      [QUEUE_PATH]: { body: QUEUE },
      [ITEMS_PATH]: { body: [[QUEUE_ITEM], 40] },
    }))
    const client = createMediaServerClient(CONFIG, fetchImpl as unknown as typeof fetch)

    const result = await getPlaybackQueue(client, { id: 'queue-1', includeItems: true })

    expect(fetchImpl).toHaveBeenCalledTimes(2)

    // The items endpoint windows around one item and ignores take/skip, so asking
    // for a page of it means widening the window instead.
    const { searchParams } = new URL((fetchImpl.mock.calls[1] as [string])[0])
    expect(searchParams.get('leading')).toBe(String(ITEMS_PAGE_SIZE - 1))
    expect(searchParams.get('includeCurrentItemInReturn')).toBe('true')
    expect(searchParams.get('take')).toBeNull()

    expect(JSON.parse(textOf(result))).toMatchObject({
      queue: { queueId: 'queue-1' },
      itemsTotal: 40,
      items: [{ queueItemId: 'item-3', mediaType: 'music_track', mediaId: 'track-3', position: 2 }],
    })
  })

  it('does not echo the queue back through each item', async () => {
    const client = createMediaServerClient(CONFIG, stubFetch({
      [QUEUE_PATH]: { body: QUEUE },
      [ITEMS_PATH]: { body: [[QUEUE_ITEM], 1] },
    }))

    const text = textOf(await getPlaybackQueue(client, { id: 'queue-1', includeItems: true }))

    expect(text).not.toMatch(/hashed-secret/)
    expect(JSON.parse(text).items[0].queue).toBeUndefined()
  })

  it('escapes the id in the path', async () => {
    const fetchImpl = jest.fn(stubFetch({}))
    const client = createMediaServerClient(CONFIG, fetchImpl as unknown as typeof fetch)

    await getPlaybackQueue(client, { id: 'a/b' })

    expect((fetchImpl.mock.calls[0] as [string])[0])
      .toBe('http://localhost:3380/api/v1/playback-queues/a%2Fb')
  })

  it('rejects an empty id before calling the server', async () => {
    const fetchImpl = jest.fn(stubFetch({}))
    const client = createMediaServerClient(CONFIG, fetchImpl as unknown as typeof fetch)

    const result = await getPlaybackQueue(client, { id: '' })

    expect(result.isError).toBe(true)
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('reports an unknown queue', async () => {
    const client = createMediaServerClient(
      CONFIG,
      stubFetch({ [QUEUE_PATH]: { status: 404, body: { message: 'Not Found' } } }),
    )

    const result = await getPlaybackQueue(client, { id: 'queue-1' })

    expect(result.isError).toBe(true)
    expect(textOf(result)).toMatch(/404/)
  })
})
