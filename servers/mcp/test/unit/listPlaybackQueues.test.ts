import { describe, expect, it, jest } from '@jest/globals'

import { createMediaServerClient } from '../../src/http/client'
import { listPlaybackQueues } from '../../src/tools/listPlaybackQueues'
import { QUEUE } from '../helpers/playbackQueueFixtures'
import { CONFIG, stubFetch } from '../helpers/stubFetch'

const QUEUES = '/api/v1/playback-queues'

function textOf(result: { content: Array<{ type: string, text?: string }> }) {
  return result.content.map((part) => part.text ?? '').join('\n')
}

describe('listPlaybackQueues', () => {
  it('unwraps the rows-and-total tuple the server answers with', async () => {
    const client = createMediaServerClient(CONFIG, stubFetch({ [QUEUES]: { body: [[QUEUE], 31] } }))

    const result = await listPlaybackQueues(client, {})

    expect(result.isError).toBeFalsy()
    expect(JSON.parse(textOf(result))).toMatchObject({
      total: 31,
      take: 12,
      skip: 0,
      queues: [{ queueId: 'queue-1', type: 'dynamic', dynamicType: 'house_mix' }],
    })
  })

  it('sends the paging arguments as query parameters', async () => {
    const fetchImpl = jest.fn(stubFetch({ [QUEUES]: { body: [[], 0] } }))
    const client = createMediaServerClient(CONFIG, fetchImpl as unknown as typeof fetch)

    await listPlaybackQueues(client, { take: 5, skip: 10, order: 'ASC' })

    const [url] = fetchImpl.mock.calls[0] as [string]
    const { searchParams } = new URL(url)
    expect(searchParams.get('take')).toBe('5')
    expect(searchParams.get('skip')).toBe('10')
    expect(searchParams.get('order')).toBe('ASC')
  })

  it('defaults to the newest queues first', async () => {
    const fetchImpl = jest.fn(stubFetch({ [QUEUES]: { body: [[], 0] } }))
    const client = createMediaServerClient(CONFIG, fetchImpl as unknown as typeof fetch)

    await listPlaybackQueues(client, {})

    const { searchParams } = new URL((fetchImpl.mock.calls[0] as [string])[0])
    expect(searchParams.get('order')).toBe('DESC')
  })

  it('does not leak the owning user record', async () => {
    const client = createMediaServerClient(CONFIG, stubFetch({ [QUEUES]: { body: [[QUEUE], 1] } }))

    expect(textOf(await listPlaybackQueues(client, {}))).not.toMatch(/hashed-secret/)
  })

  it('tolerates a server that answers with a bare array', async () => {
    const client = createMediaServerClient(CONFIG, stubFetch({ [QUEUES]: { body: [QUEUE] } }))

    const payload = JSON.parse(textOf(await listPlaybackQueues(client, {})))
    expect(payload.queues).toHaveLength(1)
    expect(payload.total).toBe(1)
  })

  it('returns the reissue guidance when the token is rejected', async () => {
    const client = createMediaServerClient(
      CONFIG,
      stubFetch({ [QUEUES]: { status: 401, body: { code: 'pat_invalid' } } }),
    )

    const result = await listPlaybackQueues(client, {})

    expect(result.isError).toBe(true)
    expect(textOf(result)).toMatch(/Admin app/)
  })
})
