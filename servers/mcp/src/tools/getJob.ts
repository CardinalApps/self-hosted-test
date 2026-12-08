import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js'

import type { components } from '../generated/mediaApi'
import type { MediaServerClient } from '../http/client'

import { jsonResult, toToolError } from './result'

export const getJobDescription =
  'Get a single background server job by its numeric row ID or its UUID job ID, including ' +
  'its task list. Use list_jobs to find a job ID first.'

type Job = components['schemas']['Job']
type JobTask = components['schemas']['JobTask']
type JobTasksResponse = [JobTask[], number]

// A job's tasks can outnumber the endpoint's default page size, and this tool
// has no paging input of its own, so ask for a page generous enough to cover
// virtually every job in one call.
const ALL_TASKS_TAKE = 500

export async function getJob(client: MediaServerClient, jobId: string): Promise<CallToolResult> {
  const encodedId = encodeURIComponent(jobId)
  let job: Job

  try {
    job = await client.get<Job>(`/api/v1/job/${encodedId}`)
  } catch (error) {
    return toToolError(error)
  }

  try {
    const [tasks, tasksTotal] = await client.get<JobTasksResponse>(
      `/api/v1/job/${encodedId}/tasks?take=${ALL_TASKS_TAKE}`,
    )
    return jsonResult({ ...job, tasks, tasksReturned: tasks.length, tasksTotal })
  } catch (error) {
    return jsonResult({
      ...job,
      tasks: { error: error instanceof Error ? error.message : String(error) },
    })
  }
}
