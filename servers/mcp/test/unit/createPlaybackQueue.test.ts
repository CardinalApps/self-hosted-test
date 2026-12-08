import { describe, expect, it, jest } from '@jest/globals'

import { createMediaServerClient } from '../../src/http/client'
import { createPlaybackQueue } from '../../src/tools/createPlaybackQueue'
import { QUEUE } from '../helpers/playbackQueueFixtures'
import { CONFIG, stubFetch } from '../helpers/stubFetch'

const QUEUES = '/api/v1/playback-queues'

function textOf(result: { content: Array<{ type: string, text?: string }> }) {
  return result.content.map((part) => part.text ?? '').join('\n')
}

describe('createPlaybackQueue', () => {
  it('creates a dynamic queue from a seed and reports the queue it made', async () => {
    const fetchImpl = jest.fn(stubFetch({ [QUEUES]: { status: 201, body: QUEUE } }))
    const client = createMediaServerClient(CONFIG, fetchImpl as unknown as typeof fetch)

    const result = await createPlaybackQueue(client, {
      type: 'dynamic',
      dynamicType: 'house_mix',
      seedMediaType: 'music_release',
      seedMediaId: 'release-1',
      libraries: ['library-1'],
    })

    expect(result.isError).toBeFalsy()
    expect(JSON.parse(textOf(result))).toMatchObject({
      queueId: 'queue-1',
      type: 'dynamic',
      dynamicType: 'house_mix',
      seedMediaType: 'music_release',
      seedMediaId: 'release-1',
      itemCount: 2,
      libraries: [{ libraryId: 'library-1', name: 'Music' }],
    })

    const [, init] = fetchImpl.mock.calls[0] as [string, RequestInit]
    expect(init.method).toBe('POST')
    expect(JSON.parse(init.body as string)).toEqual({
      type: 'dynamic',
      dynamicType: 'house_mix',
      seedMediaType: 'music_release',
      seedMediaId: 'release-1',
      libraries: [{ libraryId: 'library-1' }],
    })
  })

  it('creates a static queue from explicit track ids', async () => {
    const fetchImpl = jest.fn(stubFetch({ [QUEUES]: { status: 201, body: QUEUE } }))
    const client = createMediaServerClient(CONFIG, fetchImpl as unknown as typeof fetch)

    await createPlaybackQueue(client, { type: 'static', staticItems: ['track-1', 'track-2'] })

    const [, init] = fetchImpl.mock.calls[0] as [string, RequestInit]
    expect(JSON.parse(init.body as string)).toEqual({
      type: 'static',
      staticItems: [
        { mediaType: 'music_track', mediaId: 'track-1' },
        { mediaType: 'music_track', mediaId: 'track-2' },
      ],
    })
  })

  it('never leaks the owning user record the server attaches to a queue', async () => {
    const client = createMediaServerClient(CONFIG, stubFetch({ [QUEUES]: { status: 201, body: QUEUE } }))

    const result = await createPlaybackQueue(client, { type: 'static', staticItems: ['track-1'] })

    expect(textOf(result)).not.toMatch(/hashed-secret/)
    expect(textOf(result)).not.toMatch(/password/)
  })

  it('rejects a dynamic queue with no dynamicType before calling the server', async () => {
    const fetchImpl = jest.fn(stubFetch({ [QUEUES]: { status: 201, body: QUEUE } }))
    const client = createMediaServerClient(CONFIG, fetchImpl as unknown as typeof fetch)

    const result = await createPlaybackQueue(client, { type: 'dynamic' })

    expect(result.isError).toBe(true)
    expect(textOf(result)).toMatch(/dynamicType/)
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('rejects a static queue with no items before calling the server', async () => {
    const fetchImpl = jest.fn(stubFetch({ [QUEUES]: { status: 201, body: QUEUE } }))
    const client = createMediaServerClient(CONFIG, fetchImpl as unknown as typeof fetch)

    const result = await createPlaybackQueue(client, { type: 'static', staticItems: [] })

    expect(result.isError).toBe(true)
    expect(textOf(result)).toMatch(/staticItems/)
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('rejects a seed that names only one half of the pair', async () => {
    const fetchImpl = jest.fn(stubFetch({ [QUEUES]: { status: 201, body: QUEUE } }))
    const client = createMediaServerClient(CONFIG, fetchImpl as unknown as typeof fetch)

    const result = await createPlaybackQueue(client, {
      type: 'dynamic',
      dynamicType: 'encore',
      seedMediaId: 'release-1',
    })

    expect(result.isError).toBe(true)
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('passes a server rejection of the seed straight back', async () => {
    const client = createMediaServerClient(
      CONFIG,
      stubFetch({ [QUEUES]: { status: 400, body: { message: 'The encore queue type requires a seed.' } } }),
    )

    const result = await createPlaybackQueue(client, {
      type: 'dynamic',
      dynamicType: 'encore',
      seedMediaType: 'music_release',
      seedMediaId: 'nope',
    })

    expect(result.isError).toBe(true)
    expect(textOf(result)).toMatch(/requires a seed/)
  })
})
