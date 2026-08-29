import { execFile } from 'node:child_process'
import path from 'node:path'
import { promisify } from 'node:util'

import { afterAll, beforeAll, describe, expect, it } from '@jest/globals'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport, getDefaultEnvironment } from '@modelcontextprotocol/sdk/client/stdio.js'

import {
  FIXTURE_BATCH_SIZE,
  GOOD_TOKEN,
  LOCAL_USER,
  findClosedPort,
  startFixtureServer,
  type FixtureServer,
} from '../helpers/fixtureServer'

const execFileAsync = promisify(execFile)
const PACKAGE_ROOT = path.resolve(__dirname, '../..')

let fixture: FixtureServer

async function connect(token: string) {
  const client = new Client({ name: 'integration-test', version: '0.0.0' })

  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [path.join(PACKAGE_ROOT, 'index.js')],
    cwd: PACKAGE_ROOT,
    env: {
      ...getDefaultEnvironment(),
      CARDINAL_MCP_URL: fixture.baseUrl,
      CARDINAL_MCP_TOKEN: token,
    },
    stderr: 'ignore',
  })

  await client.connect(transport)
  return client
}

function payloadOf(result: unknown) {
  const content = (result as { content: Array<{ text?: string }> }).content
  return JSON.parse(content.map((part) => part.text ?? '').join('\n'))
}

function textOf(result: unknown) {
  const content = (result as { content: Array<{ text?: string }> }).content
  return content.map((part) => part.text ?? '').join('\n')
}

beforeAll(async () => {
  await execFileAsync('node', [path.join(PACKAGE_ROOT, '../../node_modules/typescript/bin/tsc')], {
    cwd: PACKAGE_ROOT,
  })
  fixture = await startFixtureServer()
}, 120_000)

afterAll(async () => {
  await fixture?.close()
})

const ALL_TOOL_NAMES = [
  'create_playback_queue',
  'extend_playback_queue',
  'get_index_run_logs',
  'get_index_status',
  'get_job',
  'get_music_item',
  'get_play_history',
  'get_playback_queue',
  'get_ratings',
  'get_remote_access_status',
  'get_server_status',
  'list_index_runs',
  'list_jobs',
  'list_music',
  'list_playback_queues',
  'remove_rating',
  'set_rating',
  'whoami',
].sort()

describe('stdio MCP server', () => {
  it('advertises exactly the implemented tools', async () => {
    const client = await connect(GOOD_TOKEN)

    try {
      const { tools } = await client.listTools()
      expect(tools.map((tool) => tool.name).sort()).toEqual(ALL_TOOL_NAMES)
      expect(tools.every((tool) => tool.description)).toBe(true)
    } finally {
      await client.close()
    }
  })

  it('states the rating scale on set_rating so a star count is not mistaken for one', async () => {
    const client = await connect(GOOD_TOKEN)

    try {
      const { tools } = await client.listTools()
      const setRating = tools.find((tool) => tool.name === 'set_rating')

      expect(setRating?.description).toMatch(/0 to 1/)
      expect(setRating?.description).toMatch(/star/i)
    } finally {
      await client.close()
    }
  })

  it('answers whoami with the token owner', async () => {
    const client = await connect(GOOD_TOKEN)

    try {
      const result = await client.callTool({ name: 'whoami', arguments: {} })
      expect(result.isError).toBeFalsy()
      expect(payloadOf(result)).toMatchObject({
        userId: LOCAL_USER.userId,
        username: LOCAL_USER.username,
        roles: LOCAL_USER.roles,
        cloudLinked: false,
      })
    } finally {
      await client.close()
    }
  })

  it('answers get_server_status with the full fan-out', async () => {
    const client = await connect(GOOD_TOKEN)

    try {
      const result = await client.callTool({ name: 'get_server_status', arguments: {} })
      expect(result.isError).toBeFalsy()

      const payload = payloadOf(result)
      expect(payload.reachable).toBe(true)
      expect(payload.tokenAccepted).toBe(true)
      expect(payload.endpoints.health).toEqual({ state: 'normal' })
      expect(payload.endpoints.instance).toMatchObject({ serverName: 'Integration' })
      expect(payload.endpoints.versions).toMatchObject({ cardinal_media_server: '9.9.9' })
      expect(payload.endpoints.releaseChannels).toEqual({ current: 'development' })
      // A development-channel server has nothing to compare against.
      expect(payload.endpoints.updates.error).toMatch(/503/)
    } finally {
      await client.close()
    }
  })

  it('fails whoami with reissue guidance when the token is rejected', async () => {
    const client = await connect('cardinal_pat_revoked')

    try {
      const result = await client.callTool({ name: 'whoami', arguments: {} })
      expect(result.isError).toBe(true)
      expect(textOf(result)).toMatch(/Admin app/)
      expect(textOf(result)).toMatch(/pat_invalid/)
    } finally {
      await client.close()
    }
  })

  // A rejected token makes every route answer 401, so reaching the public ones
  // means retrying with no Authorization header.
  it('still returns the unauthenticated status subset when the token is rejected', async () => {
    const client = await connect('cardinal_pat_revoked')

    try {
      const result = await client.callTool({ name: 'get_server_status', arguments: {} })
      expect(result.isError).toBeFalsy()

      const payload = payloadOf(result)
      expect(payload.reachable).toBe(true)
      expect(payload.tokenAccepted).toBe(false)
      expect(payload.endpoints.health).toEqual({ state: 'normal' })
      expect(payload.endpoints.instance).toMatchObject({ serverName: 'Integration' })
      expect(payload.endpoints.releaseChannels).toEqual({ current: 'development' })
      expect(payload.endpoints.versions.error).toMatch(/Admin app/)
      expect(payload.notes).toHaveLength(1)
      expect(payload.notes[0]).toMatch(/reachable/i)
    } finally {
      await client.close()
    }
  })

  it('creates, lists, reads and extends a dynamic queue over one connection', async () => {
    const client = await connect(GOOD_TOKEN)

    try {
      const created = await client.callTool({
        name: 'create_playback_queue',
        arguments: {
          type: 'dynamic',
          dynamicType: 'house_mix',
          seedMediaType: 'music_release',
          seedMediaId: 'release-1',
          libraries: ['library-1'],
        },
      })
      expect(created.isError).toBeFalsy()

      const queue = payloadOf(created)
      expect(queue).toMatchObject({
        type: 'dynamic',
        dynamicType: 'house_mix',
        seedMediaId: 'release-1',
        itemCount: FIXTURE_BATCH_SIZE,
        libraries: [{ libraryId: 'library-1' }],
      })

      const listed = await client.callTool({ name: 'list_playback_queues', arguments: {} })
      expect(payloadOf(listed).queues[0].queueId).toBe(queue.queueId)

      const read = await client.callTool({
        name: 'get_playback_queue',
        arguments: { id: queue.queueId, includeItems: true },
      })
      const detail = payloadOf(read)
      expect(detail.itemsTotal).toBe(FIXTURE_BATCH_SIZE)
      expect(detail.items).toHaveLength(FIXTURE_BATCH_SIZE)
      expect(detail.items[0]).toMatchObject({ mediaType: 'music_track', position: 0 })

      const extended = await client.callTool({
        name: 'extend_playback_queue',
        arguments: { id: queue.queueId, count: 2 },
      })
      expect(payloadOf(extended)).toMatchObject({
        batches: 2,
        added: FIXTURE_BATCH_SIZE * 2,
        exhausted: false,
      })
    } finally {
      await client.close()
    }
  })

  it('refuses to extend a static queue with the server\'s own reason', async () => {
    const client = await connect(GOOD_TOKEN)

    try {
      const created = await client.callTool({
        name: 'create_playback_queue',
        arguments: { type: 'static', staticItems: ['track-a', 'track-b'] },
      })
      const { queueId } = payloadOf(created)

      const extended = await client.callTool({
        name: 'extend_playback_queue',
        arguments: { id: queueId },
      })

      expect(extended.isError).toBe(true)
      expect(textOf(extended)).toMatch(/static queue/)
    } finally {
      await client.close()
    }
  })

  it('sets a rating, reads it back, and removes it', async () => {
    const client = await connect(GOOD_TOKEN)

    try {
      const set = await client.callTool({
        name: 'set_rating',
        arguments: { mediaType: 'music_track', mediaId: 'track-rated', rating: 1 },
      })
      expect(set.isError).toBeFalsy()
      expect(payloadOf(set)).toMatchObject({ mediaId: 'track-rated', rating: 1, favorite: true })

      const removed = await client.callTool({
        name: 'remove_rating',
        arguments: { mediaType: 'music_track', mediaId: 'track-rated' },
      })
      expect(payloadOf(removed)).toEqual({
        removed: true,
        mediaType: 'music_track',
        mediaId: 'track-rated',
      })

      const again = await client.callTool({
        name: 'remove_rating',
        arguments: { mediaType: 'music_track', mediaId: 'track-rated' },
      })
      expect(again.isError).toBe(true)
    } finally {
      await client.close()
    }
  })

  it('rejects an out-of-range rating without reaching the server', async () => {
    const client = await connect(GOOD_TOKEN)

    try {
      const result = await client.callTool({
        name: 'set_rating',
        arguments: { mediaType: 'music_track', mediaId: 'track-1', rating: 4 },
      })

      expect(result.isError).toBe(true)
      expect(textOf(result)).toMatch(/between 0 and 1/)
    } finally {
      await client.close()
    }
  })

  it('fails a write with reissue guidance when the token is rejected', async () => {
    const client = await connect('cardinal_pat_revoked')

    try {
      const result = await client.callTool({
        name: 'create_playback_queue',
        arguments: { type: 'static', staticItems: ['track-1'] },
      })

      expect(result.isError).toBe(true)
      expect(textOf(result)).toMatch(/Admin app/)
      expect(textOf(result)).toMatch(/pat_invalid/)
    } finally {
      await client.close()
    }
  })

  it('reports an unreachable server with the underlying reason', async () => {
    const closedPort = await findClosedPort()
    const client = new Client({ name: 'integration-test', version: '0.0.0' })
    const transport = new StdioClientTransport({
      command: process.execPath,
      args: [path.join(PACKAGE_ROOT, 'index.js')],
      cwd: PACKAGE_ROOT,
      env: {
        ...getDefaultEnvironment(),
        CARDINAL_MCP_URL: `http://127.0.0.1:${closedPort}`,
        CARDINAL_MCP_TOKEN: GOOD_TOKEN,
      },
      stderr: 'ignore',
    })
    await client.connect(transport)

    try {
      const result = await client.callTool({ name: 'get_server_status', arguments: {} })
      expect(result.isError).toBe(true)
      expect(textOf(result)).toMatch(new RegExp(`unreachable at http://127\\.0\\.0\\.1:${closedPort}`))
      expect(textOf(result)).toMatch(/ECONNREFUSED/)
    } finally {
      await client.close()
    }
  })

  it('answers get_index_status with the three-call fan-out', async () => {
    const client = await connect(GOOD_TOKEN)

    try {
      const result = await client.callTool({ name: 'get_index_status', arguments: {} })
      expect(result.isError).toBeFalsy()

      const payload = payloadOf(result)
      expect(payload.state).toEqual({ state: 'idle' })
      expect(payload.counts).toMatchObject({ musicFiles: 3 })
      expect(payload.directories).toEqual({ music: ['/media/music'] })
    } finally {
      await client.close()
    }
  })

  // Every field of get_index_status needs the token, unlike get_server_status,
  // so a rejected token degrades all three rather than leaving any untouched.
  it('degrades every field of get_index_status when the token is rejected', async () => {
    const client = await connect('cardinal_pat_revoked')

    try {
      const result = await client.callTool({ name: 'get_index_status', arguments: {} })
      expect(result.isError).toBeFalsy()

      const payload = payloadOf(result)
      expect(payload.state.error).toMatch(/Admin app/)
      expect(payload.counts.error).toMatch(/Admin app/)
      expect(payload.directories.error).toMatch(/Admin app/)
    } finally {
      await client.close()
    }
  })

  it('answers list_index_runs with the unwrapped runs and total', async () => {
    const client = await connect(GOOD_TOKEN)

    try {
      const result = await client.callTool({ name: 'list_index_runs', arguments: {} })
      expect(result.isError).toBeFalsy()

      const payload = payloadOf(result)
      expect(payload.total).toBe(1)
      expect(payload.runs).toEqual([
        { runId: 'run-1', status: 'completed', indexed: 3, deleted: 0, skipped: 0 },
      ])
    } finally {
      await client.close()
    }
  })

  it('answers get_index_run_logs for a given run', async () => {
    const client = await connect(GOOD_TOKEN)

    try {
      const result = await client.callTool({ name: 'get_index_run_logs', arguments: { runId: 'run-1' } })
      expect(result.isError).toBeFalsy()

      const payload = payloadOf(result)
      expect(payload.total).toBe(1)
      expect(payload.logs).toEqual([{ id: 1, event: 'FILE_INDEXED', filePath: '/media/music/song.mp3' }])
    } finally {
      await client.close()
    }
  })

  it('answers list_jobs with the unwrapped jobs and total', async () => {
    const client = await connect(GOOD_TOKEN)

    try {
      const result = await client.callTool({ name: 'list_jobs', arguments: {} })
      expect(result.isError).toBeFalsy()

      const payload = payloadOf(result)
      expect(payload.total).toBe(1)
      expect(payload.jobs).toEqual([{ jobId: 'job-1', type: 'generate_waveforms', status: 'completed' }])
    } finally {
      await client.close()
    }
  })

  it('answers get_job with the job merged with its tasks', async () => {
    const client = await connect(GOOD_TOKEN)

    try {
      const result = await client.callTool({ name: 'get_job', arguments: { jobId: 'job-1' } })
      expect(result.isError).toBeFalsy()

      const payload = payloadOf(result)
      expect(payload.jobId).toBe('job-1')
      expect(payload.tasks).toEqual([{ jobTaskId: 'task-1', status: 'completed' }])
      expect(payload.tasksTotal).toBe(1)
    } finally {
      await client.close()
    }
  })

  it('answers get_remote_access_status with the three-call fan-out', async () => {
    const client = await connect(GOOD_TOKEN)

    try {
      const result = await client.callTool({ name: 'get_remote_access_status', arguments: {} })
      expect(result.isError).toBeFalsy()

      const payload = payloadOf(result)
      expect(payload.connect).toMatchObject({ enabled: true, state: 'connected' })
      expect(payload.vanity).toMatchObject({ primary: 'my-server' })
      expect(payload.portMapper).toMatchObject({ state: 'active' })
    } finally {
      await client.close()
    }
  })

  it('answers get_music_item for each kind of music item', async () => {
    const client = await connect(GOOD_TOKEN)

    try {
      const track = await client.callTool({ name: 'get_music_item', arguments: { kind: 'track', id: 'track-1' } })
      expect(payloadOf(track)).toMatchObject({ musicTrackId: 'track-1' })

      const release = await client.callTool({
        name: 'get_music_item',
        arguments: { kind: 'release', id: 'release-1' },
      })
      expect(payloadOf(release)).toMatchObject({ musicReleaseId: 'release-1' })

      const artist = await client.callTool({
        name: 'get_music_item',
        arguments: { kind: 'artist', id: 'artist-1' },
      })
      expect(payloadOf(artist)).toMatchObject({ musicArtistId: 'artist-1' })

      const genre = await client.callTool({ name: 'get_music_item', arguments: { kind: 'genre', id: '1' } })
      expect(payloadOf(genre)).toMatchObject({ musicGenreId: 'genre-1' })
    } finally {
      await client.close()
    }
  })

  it('answers list_music for each kind of music item', async () => {
    const client = await connect(GOOD_TOKEN)

    try {
      const tracks = await client.callTool({ name: 'list_music', arguments: { kind: 'track' } })
      expect(payloadOf(tracks).tracks).toEqual([{ musicTrackId: 'track-1', title: 'Integration Song' }])

      const releases = await client.callTool({ name: 'list_music', arguments: { kind: 'release' } })
      expect(payloadOf(releases).releases).toEqual([{ musicReleaseId: 'release-1', title: 'Integration Album' }])

      const artists = await client.callTool({ name: 'list_music', arguments: { kind: 'artist' } })
      expect(payloadOf(artists).artists).toEqual([{ musicArtistId: 'artist-1', name: 'Integration Artist' }])
    } finally {
      await client.close()
    }
  })

  it('answers get_play_history with the unwrapped entries and total', async () => {
    const client = await connect(GOOD_TOKEN)

    try {
      const result = await client.callTool({ name: 'get_play_history', arguments: {} })
      expect(result.isError).toBeFalsy()

      const payload = payloadOf(result)
      expect(payload.total).toBe(1)
      expect(payload.history).toEqual([{ playbackEntryId: 'entry-1', progress: 0.5 }])
    } finally {
      await client.close()
    }
  })

  it('answers get_ratings with the unwrapped ratings and total', async () => {
    const client = await connect(GOOD_TOKEN)

    try {
      const result = await client.callTool({ name: 'get_ratings', arguments: {} })
      expect(result.isError).toBeFalsy()

      const payload = payloadOf(result)
      expect(payload.total).toBe(1)
      expect(payload.ratings).toEqual([
        { ratingId: 'rating-1', rating: 0.8, mediaType: 'music_track', mediaId: 'track-1' },
      ])
    } finally {
      await client.close()
    }
  })
})
