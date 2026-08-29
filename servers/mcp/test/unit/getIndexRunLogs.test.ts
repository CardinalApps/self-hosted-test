import { describe, expect, it, jest } from '@jest/globals'

import { createMediaServerClient } from '../../src/http/client'
import { getIndexRunLogs } from '../../src/tools/getIndexRunLogs'
import { CONFIG, stubFetch } from '../helpers/stubFetch'

const RUN_LOGS = '/api/v1/index/run/logs'

function run(routes: Parameters<typeof stubFetch>[0], input: Parameters<typeof getIndexRunLogs>[1]) {
  return getIndexRunLogs(createMediaServerClient(CONFIG, stubFetch(routes)), input)
}

function payloadOf(result: { content: Array<{ type: string, text?: string }> }) {
  return JSON.parse(result.content.map((part) => part.text ?? '').join('\n'))
}

describe('getIndexRunLogs', () => {
  it('returns the logs and total count for a run', async () => {
    const result = await run({
      [RUN_LOGS]: { body: [[{ id: 1, event: 'FILE_INDEXED', filePath: '/media/song.mp3' }], 3] },
    }, { runId: 'run-1' })

    expect(result.isError).toBeFalsy()

    const payload = payloadOf(result)
    expect(payload.total).toBe(3)
    expect(payload.logs).toEqual([{ id: 1, event: 'FILE_INDEXED', filePath: '/media/song.mp3' }])
  })

  it('sends runId and paging in the query string', async () => {
    const fetchImpl = jest.fn(async () => new Response(JSON.stringify([[], 0]), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    }))
    const client = createMediaServerClient(CONFIG, fetchImpl as unknown as typeof fetch)

    await getIndexRunLogs(client, { runId: 'run-1', take: 25, skip: 5 })

    const [url] = fetchImpl.mock.calls[0] as [string]
    expect(url).toBe(`${CONFIG.baseUrl}${RUN_LOGS}?runId=run-1&take=25&skip=5`)
  })

  it('returns a tool error when the server rejects the token', async () => {
    const result = await run({ [RUN_LOGS]: { status: 401, body: { code: 'pat_invalid' } } }, { runId: 'run-1' })

    expect(result.isError).toBe(true)
    expect(result.content[0].text).toMatch(/Admin app/)
  })
})
