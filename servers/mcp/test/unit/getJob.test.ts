import { describe, expect, it } from '@jest/globals'

import { createMediaServerClient } from '../../src/http/client'
import { getJob } from '../../src/tools/getJob'
import { CONFIG, stubFetch } from '../helpers/stubFetch'

const JOB = '/api/v1/job/job-1'
const TASKS = '/api/v1/job/job-1/tasks'

const JOB_BODY = { jobId: 'job-1', type: 'generate_waveforms', status: 'running', totalTasks: 2 }

function run(routes: Parameters<typeof stubFetch>[0], jobId = 'job-1') {
  return getJob(createMediaServerClient(CONFIG, stubFetch(routes)), jobId)
}

function payloadOf(result: { content: Array<{ type: string, text?: string }> }) {
  return JSON.parse(result.content.map((part) => part.text ?? '').join('\n'))
}

describe('getJob', () => {
  it('fetches the job and merges its tasks into one result', async () => {
    const result = await run({
      [JOB]: { body: JOB_BODY },
      [TASKS]: { body: [[{ jobTaskId: 'task-1', status: 'completed' }], 2] },
    })

    expect(result.isError).toBeFalsy()

    const payload = payloadOf(result)
    expect(payload.jobId).toBe('job-1')
    expect(payload.tasks).toEqual([{ jobTaskId: 'task-1', status: 'completed' }])
    expect(payload.tasksReturned).toBe(1)
    expect(payload.tasksTotal).toBe(2)
  })

  it('degrades the tasks field when the tasks call fails, but still returns the job', async () => {
    const result = await run({
      [JOB]: { body: JOB_BODY },
      [TASKS]: { status: 403, body: { message: 'Forbidden resource' } },
    })

    expect(result.isError).toBeFalsy()

    const payload = payloadOf(result)
    expect(payload.jobId).toBe('job-1')
    expect(payload.tasks.error).toMatch(/capabilit/i)
  })

  it('returns a tool error when the job itself cannot be fetched', async () => {
    const result = await run({
      [JOB]: { status: 401, body: { code: 'pat_invalid' } },
      [TASKS]: { body: [[], 0] },
    })

    expect(result.isError).toBe(true)
    expect(result.content[0].text).toMatch(/Admin app/)
  })
})
