import { describe, expect, it } from '@jest/globals'

import { createMediaServerClient } from '../../src/http/client'
import { getIndexStatus } from '../../src/tools/getIndexStatus'
import { CONFIG, stubFetch } from '../helpers/stubFetch'

const STATE = '/api/v1/index/state'
const COUNTS = '/api/v1/index/counts'
const DIRECTORIES = '/api/v1/index/directories'

const HEALTHY = {
  [STATE]: { body: { state: 'idle' } },
  [COUNTS]: { body: { musicFiles: 10, photoFiles: 12, movieFiles: 20, tvFiles: 24 } },
  [DIRECTORIES]: { body: { music: ['/media/music'] } },
}

function run(routes: Parameters<typeof stubFetch>[0]) {
  return getIndexStatus(createMediaServerClient(CONFIG, stubFetch(routes)))
}

function payloadOf(result: { content: Array<{ type: string, text?: string }> }) {
  return JSON.parse(result.content.map((part) => part.text ?? '').join('\n'))
}

describe('getIndexStatus', () => {
  it('fans out over all three endpoints and merges them into one result', async () => {
    const result = await run(HEALTHY)

    expect(result.isError).toBeFalsy()

    const payload = payloadOf(result)
    expect(payload.state).toEqual({ state: 'idle' })
    expect(payload.counts).toMatchObject({ musicFiles: 10 })
    expect(payload.directories).toEqual({ music: ['/media/music'] })
  })

  it('degrades just the counts field when only that endpoint is rejected', async () => {
    const result = await run({
      ...HEALTHY,
      [COUNTS]: { status: 401, body: { code: 'pat_invalid' } },
    })

    expect(result.isError).toBeFalsy()

    const payload = payloadOf(result)
    expect(payload.state).toEqual({ state: 'idle' })
    expect(payload.counts.error).toMatch(/Admin app/)
    expect(payload.directories).toEqual({ music: ['/media/music'] })
  })

  it('fails as a whole when the server cannot be reached at all', async () => {
    const unreachable = { throws: new Error('fetch failed') }
    const result = await run({ [STATE]: unreachable, [COUNTS]: unreachable, [DIRECTORIES]: unreachable })

    expect(result.isError).toBe(true)
    expect(result.content[0].text).toMatch(/unreachable at http:\/\/localhost:3380/)
  })
})
