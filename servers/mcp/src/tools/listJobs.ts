import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js'

import type { components } from '../generated/mediaApi'
import type { MediaServerClient } from '../http/client'

import { buildQuery } from './query'
import { jsonResult, toToolError } from './result'

export const listJobsDescription =
  'List background server jobs (thumbnail generation, waveform generation, cloud backup and ' +
  'restore, and similar), newest first. Paging only; use get_job to inspect one job in detail.'

export interface ListJobsInput {
  take?: number
  skip?: number
  order?: 'ASC' | 'DESC'
}

type Job = components['schemas']['Job']
type JobsResponse = [Job[], number]

export async function listJobs(client: MediaServerClient, input: ListJobsInput): Promise<CallToolResult> {
  const query = buildQuery({ take: input.take, skip: input.skip, order: input.order })

  try {
    const [jobs, total] = await client.get<JobsResponse>(`/api/v1/jobs${query}`)
    return jsonResult({ jobs, total })
  } catch (error) {
    return toToolError(error)
  }
}
