import { describe, expect, it, jest } from '@jest/globals'

import { createMediaServerClient } from '../../src/http/client'
import { extendPlaybackQueue } from '../../src/tools/extendPlaybackQueue'
import { QUEUE_ITEM } from '../helpers/playbackQueueFixtures'
import { CONFIG, stubFetch } from '../helpers/stubFetch'

const EXTEND_PATH = '/api/v1/playback-queues/queue-1/extend'

function textOf(result: { content: Array<{ type: string, text?: string }> }) {
  return result.content.map((part) => part.text ?? '').join('\n')
}

describe('extendPlaybackQueue', () => {
  it('asks for one batch by default and reports what was added', async () => {
    const fetchImpl = jest.fn(stubFetch({ [EXTEND_PATH]: { status: 201, body: [QUEUE_ITEM] } }))
    const client = createMediaServerClient(CONFIG, fetchImpl as unknown as typeof fetch)

    const result = await extendPlaybackQueue(client, { id: 'queue-1' })

    expect(result.isError).toBeFalsy()
    expect(JSON.parse(textOf(result))).toMatchObject({
      queueId: 'queue-1',
      batches: 1,
      added: 1,
      items: [{ queueItemId: 'item-3', mediaId: 'track-3', position: 2 }],
    })

    expect(fetchImpl).toHaveBeenCalledTimes(1)
    const [, init] = fetchImpl.mock.calls[0] as [string, RequestInit]
    expect(init.method).toBe('POST')
    expect(JSON.parse(init.body as string)).toEqual({})
  })

  it('requests as many batches as asked for', async () => {
    const fetchImpl = jest.fn(stubFetch({ [EXTEND_PATH]: { status: 201, body: [QUEUE_ITEM] } }))
    const client = createMediaServerClient(CONFIG, fetchImpl as unknown as typeof fetch)

    const result = await extendPlaybackQueue(client, { id: 'queue-1', count: 3 })

    expect(fetchImpl).toHaveBeenCalledTimes(3)
    expect(JSON.parse(textOf(result))).toMatchObject({ batches: 3, added: 3 })
  })

  it('stops early when the queue has run out of material', async () => {
    let call = 0
    const fetchImpl = jest.fn(stubFetch({
      [EXTEND_PATH]: () => (call++ === 0 ? { status: 201, body: [QUEUE_ITEM] } : { status: 201, body: [] }),
    }))
    const client = createMediaServerClient(CONFIG, fetchImpl as unknown as typeof fetch)

    const result = await extendPlaybackQueue(client, { id: 'queue-1', count: 4 })

    expect(fetchImpl).toHaveBeenCalledTimes(2)
    expect(JSON.parse(textOf(result))).toMatchObject({ batches: 2, added: 1, exhausted: true })
  })

  it('rejects a batch count outside the allowed range before calling the server', async () => {
    const fetchImpl = jest.fn(stubFetch({ [EXTEND_PATH]: { status: 201, body: [] } }))
    const client = createMediaServerClient(CONFIG, fetchImpl as unknown as typeof fetch)

    const result = await extendPlaybackQueue(client, { id: 'queue-1', count: 99 })

    expect(result.isError).toBe(true)
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('rejects an empty id before calling the server', async () => {
    const fetchImpl = jest.fn(stubFetch({}))
    const client = createMediaServerClient(CONFIG, fetchImpl as unknown as typeof fetch)

    expect((await extendPlaybackQueue(client, { id: ' ' })).isError).toBe(true)
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  // The Media Server refuses this outright rather than inventing items.
  it('surfaces the refusal to extend a static queue', async () => {
    const client = createMediaServerClient(CONFIG, stubFetch({
      [EXTEND_PATH]: {
        status: 400,
        body: { message: 'A static queue can only be extended with explicit items.' },
      },
    }))

    const result = await extendPlaybackQueue(client, { id: 'queue-1' })

    expect(result.isError).toBe(true)
    expect(textOf(result)).toMatch(/static queue/)
  })

  it('keeps the items already added when a later batch fails', async () => {
    let call = 0
    const client = createMediaServerClient(CONFIG, stubFetch({
      [EXTEND_PATH]: () => (call++ === 0
        ? { status: 201, body: [QUEUE_ITEM] }
        : { status: 500, body: { message: 'boom' } }),
    }))

    const result = await extendPlaybackQueue(client, { id: 'queue-1', count: 2 })

    expect(result.isError).toBe(true)
    expect(textOf(result)).toMatch(/1 item/)
    expect(textOf(result)).toMatch(/boom/)
  })
})
