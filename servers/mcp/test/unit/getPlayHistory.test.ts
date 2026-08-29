import { describe, expect, it } from '@jest/globals'

import { createMediaServerClient } from '../../src/http/client'
import { getPlayHistory } from '../../src/tools/getPlayHistory'
import { CONFIG, stubFetch } from '../helpers/stubFetch'

const HISTORY = '/api/v1/music/history'

function run(routes: Parameters<typeof stubFetch>[0], input: Parameters<typeof getPlayHistory>[1] = {}) {
  return getPlayHistory(createMediaServerClient(CONFIG, stubFetch(routes)), input)
}

function payloadOf(result: { content: Array<{ type: string, text?: string }> }) {
  return JSON.parse(result.content.map((part) => part.text ?? '').join('\n'))
}

describe('getPlayHistory', () => {
  it('returns the history and total count from the paginated response', async () => {
    const result = await run({
      [HISTORY]: { body: [[{ playbackEntryId: 'entry-1', progress: 0.5 }], 40] },
    })

    expect(result.isError).toBeFalsy()

    const payload = payloadOf(result)
    expect(payload.total).toBe(40)
    expect(payload.history).toEqual([{ playbackEntryId: 'entry-1', progress: 0.5 }])
  })

  it('returns a tool error when the server rejects the token', async () => {
    const result = await run({ [HISTORY]: { status: 401, body: { code: 'pat_invalid' } } })

    expect(result.isError).toBe(true)
    expect(result.content[0].text).toMatch(/Admin app/)
  })
})
