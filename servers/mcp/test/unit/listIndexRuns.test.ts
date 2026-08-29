import { describe, expect, it, jest } from '@jest/globals'

import { createMediaServerClient } from '../../src/http/client'
import { listIndexRuns } from '../../src/tools/listIndexRuns'
import { CONFIG, stubFetch } from '../helpers/stubFetch'

const RUNS = '/api/v1/index/runs'

function run(routes: Parameters<typeof stubFetch>[0], input: Parameters<typeof listIndexRuns>[1] = {}) {
  return listIndexRuns(createMediaServerClient(CONFIG, stubFetch(routes)), input)
}

function payloadOf(result: { content: Array<{ type: string, text?: string }> }) {
  return JSON.parse(result.content.map((part) => part.text ?? '').join('\n'))
}

describe('listIndexRuns', () => {
  it('returns the runs and total count from the paginated response', async () => {
    const result = await run({
      [RUNS]: { body: [[{ runId: 'run-1', indexed: 5, deleted: 0, skipped: 1 }], 24] },
    })

    expect(result.isError).toBeFalsy()

    const payload = payloadOf(result)
    expect(payload.total).toBe(24)
    expect(payload.runs).toEqual([{ runId: 'run-1', indexed: 5, deleted: 0, skipped: 1 }])
  })

  it('sends paging parameters in the query string', async () => {
    const fetchImpl = jest.fn(async () => new Response(JSON.stringify([[], 0]), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    }))
    const client = createMediaServerClient(CONFIG, fetchImpl as unknown as typeof fetch)

    await listIndexRuns(client, { take: 5, skip: 10, order: 'DESC' })

    const [url] = fetchImpl.mock.calls[0] as [string]
    expect(url).toBe(`${CONFIG.baseUrl}${RUNS}?take=5&skip=10&order=DESC`)
  })

  it('omits paging parameters that were not given', async () => {
    const fetchImpl = jest.fn(async () => new Response(JSON.stringify([[], 0]), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    }))
    const client = createMediaServerClient(CONFIG, fetchImpl as unknown as typeof fetch)

    await listIndexRuns(client, {})

    const [url] = fetchImpl.mock.calls[0] as [string]
    expect(url).toBe(`${CONFIG.baseUrl}${RUNS}`)
  })

  it('returns a tool error when the server rejects the token', async () => {
    const result = await run({ [RUNS]: { status: 401, body: { code: 'pat_invalid' } } })

    expect(result.isError).toBe(true)
    expect(result.content[0].text).toMatch(/Admin app/)
  })
})
