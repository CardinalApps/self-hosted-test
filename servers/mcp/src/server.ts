import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { z } from 'zod'

import type { MediaServerClient } from './http/client'

import { getIndexRunLogs, getIndexRunLogsDescription } from './tools/getIndexRunLogs'
import { getIndexStatus, getIndexStatusDescription } from './tools/getIndexStatus'
import { getJob, getJobDescription } from './tools/getJob'
import { getMusicItem, getMusicItemDescription } from './tools/getMusicItem'
import { getPlayHistory, getPlayHistoryDescription } from './tools/getPlayHistory'
import { getRatings, getRatingsDescription } from './tools/getRatings'
import { getRemoteAccessStatus, getRemoteAccessStatusDescription } from './tools/getRemoteAccessStatus'
import { getServerStatus, getServerStatusDescription } from './tools/getServerStatus'
import { listIndexRuns, listIndexRunsDescription } from './tools/listIndexRuns'
import { listJobs, listJobsDescription } from './tools/listJobs'
import { listMusic, listMusicDescription } from './tools/listMusic'
import { whoami, whoamiDescription } from './tools/whoami'

import pkgJson from '../package.json'

const pagingShape = {
  take: z.number().int().positive().optional().describe('Page size. Server default is 12.'),
  skip: z.number().int().min(0).optional().describe('Rows to skip. Server default is 0.'),
  order: z.enum(['ASC', 'DESC']).optional().describe('Sort direction.'),
}

/**
 * Tool names are chosen for the model, not lifted from the OpenAPI operationIds
 * — those are not unique across the Media Server API.
 */
export function createServer(client: MediaServerClient): McpServer {
  const server = new McpServer(
    { name: 'cardinal-media-server', version: pkgJson.version },
    { capabilities: { tools: {} } },
  )

  server.registerTool(
    'whoami',
    { title: 'Who am I', description: whoamiDescription, inputSchema: {} },
    () => whoami(client),
  )

  server.registerTool(
    'get_server_status',
    { title: 'Get server status', description: getServerStatusDescription, inputSchema: {} },
    () => getServerStatus(client),
  )

  server.registerTool(
    'get_index_status',
    { title: 'Get index status', description: getIndexStatusDescription, inputSchema: {} },
    () => getIndexStatus(client),
  )

  server.registerTool(
    'list_index_runs',
    { title: 'List indexing runs', description: listIndexRunsDescription, inputSchema: pagingShape },
    (input) => listIndexRuns(client, input),
  )

  server.registerTool(
    'get_index_run_logs',
    {
      title: 'Get indexing run logs',
      description: getIndexRunLogsDescription,
      inputSchema: {
        runId: z.string().describe('The run to get logs for, from list_index_runs or get_index_status.'),
        take: pagingShape.take,
        skip: pagingShape.skip,
      },
    },
    (input) => getIndexRunLogs(client, input),
  )

  server.registerTool(
    'list_jobs',
    { title: 'List jobs', description: listJobsDescription, inputSchema: pagingShape },
    (input) => listJobs(client, input),
  )

  server.registerTool(
    'get_job',
    {
      title: 'Get job',
      description: getJobDescription,
      inputSchema: { jobId: z.string().describe('The job\'s numeric row ID or UUID job ID.') },
    },
    ({ jobId }) => getJob(client, jobId),
  )

  server.registerTool(
    'get_remote_access_status',
    {
      title: 'Get Remote Access status',
      description: getRemoteAccessStatusDescription,
      inputSchema: {},
    },
    () => getRemoteAccessStatus(client),
  )

  server.registerTool(
    'get_music_item',
    {
      title: 'Get music item',
      description: getMusicItemDescription,
      inputSchema: {
        kind: z.enum(['track', 'release', 'artist', 'genre']).describe('Which kind of music item to fetch.'),
        id: z.string().describe('The item\'s ID.'),
      },
    },
    ({ kind, id }) => getMusicItem(client, kind, id),
  )

  server.registerTool(
    'get_play_history',
    { title: 'Get play history', description: getPlayHistoryDescription, inputSchema: pagingShape },
    (input) => getPlayHistory(client, input),
  )

  server.registerTool(
    'get_ratings',
    {
      title: 'Get ratings',
      description: getRatingsDescription,
      inputSchema: {
        favorites: z.boolean().optional().describe('Only ratings marked as a favorite.'),
        type: z.enum(['music_track']).optional().describe('Media type to filter by. Only music_track exists today.'),
        sort: z.enum(['createdAt', 'rating']).optional(),
        ...pagingShape,
      },
    },
    (input) => getRatings(client, input),
  )

  server.registerTool(
    'list_music',
    {
      title: 'List music',
      description: listMusicDescription,
      inputSchema: {
        kind: z.enum(['track', 'release', 'artist']).describe('Which kind of music item to list.'),
        ...pagingShape,
        orderBy: z.string().optional().describe('Sort field. Valid values depend on kind; see the tool description.'),
        libraries: z.array(z.string()).optional().describe('Restrict to these library IDs.'),
        favorites: z.boolean().optional().describe('track, release: only favorited items.'),
        hot: z.boolean().optional().describe('track only: only tracks the user is currently hooked on.'),
        releasedSince: z.string().optional().describe('track only: YYYY-MM-DD, only tracks released on or after this date.'),
        includeRelease: z.boolean().optional().describe('track only: include the release relation. Server default true.'),
        includeArtists: z.boolean().optional().describe('track, release: include the artists relation. Server default true for track.'),
        includeReleases: z.boolean().optional().describe('artist only: include the releases relation.'),
        includeTracks: z.boolean().optional().describe('release, artist: include the tracks relation.'),
        includeGenres: z.boolean().optional().describe('release only: include the genres relation.'),
        includeThumbnails: z.boolean().optional().describe('release only: include cover art thumbnails.'),
        includeMetadata: z.boolean().optional().describe('track, release, artist: include raw embedded metadata.'),
        includePlayCount: z.boolean().optional().describe('track only: include the computed play count. Server default true.'),
        includeRating: z.boolean().optional().describe('track only: include the computed rating (0-1 float). Server default true.'),
      },
    },
    (input) => listMusic(client, input),
  )

  return server
}
