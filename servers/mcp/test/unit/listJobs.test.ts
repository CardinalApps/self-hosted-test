import { describe, expect, it } from '@jest/globals'

import { createMediaServerClient } from '../../src/http/client'
import { listJobs } from '../../src/tools/listJobs'
import { CONFIG, stubFetch } from '../helpers/stubFetch'

const JOBS = '/api/v1/jobs'

function run(routes: Parameters<typeof stubFetch>[0], input: Parameters<typeof listJobs>[1] = {}) {
  return listJobs(createMediaServerClient(CONFIG, stubFetch(routes)), input)
}

function payloadOf(result: { content: Array<{ type: string, text?: string }> }) {
  return JSON.parse(result.content.map((part) => part.text ?? '').join('\n'))
}

describe('listJobs', () => {
  it('returns the jobs and total count from the paginated response', async () => {
    const result = await run({
      [JOBS]: { body: [[{ jobId: 'job-1', type: 'generate_waveforms', status: 'running' }], 7] },
    })

    expect(result.isError).toBeFalsy()

    const payload = payloadOf(result)
    expect(payload.total).toBe(7)
    expect(payload.jobs).toEqual([{ jobId: 'job-1', type: 'generate_waveforms', status: 'running' }])
  })

  it('returns a tool error when the server rejects the token', async () => {
    const result = await run({ [JOBS]: { status: 401, body: { code: 'pat_invalid' } } })

    expect(result.isError).toBe(true)
    expect(result.content[0].text).toMatch(/Admin app/)
  })
})
