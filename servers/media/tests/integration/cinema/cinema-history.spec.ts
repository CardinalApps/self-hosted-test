import * as path from 'path'
import * as request from 'supertest'
import { getRepositoryToken } from '@nestjs/typeorm'
import { Repository } from 'typeorm'

import { createTestApp, destroyTestApp, waitForBackgroundJobs, TestApp } from '../../helpers/create-app'
import { UserService } from '../../../src/modules/user/user.service'
import { IndexingStates, RunType } from '../../../src/modules/indexing/enums'
import { Video } from '../../../src/modules/video/video.entity'

const MOVIES_FIXTURES_DIR = path.resolve(__dirname, '../../fixtures/movies')
const TV_FIXTURES_DIR = path.resolve(__dirname, '../../fixtures/tv')

/*
  The fixture files are a second long, which no watch history threshold was written for: a
  minute of a one-second video is a finished one. The durations are stretched to feature
  length in the database so the real thresholds (60 seconds watched, 90% finished) are the
  things under test rather than the fixtures.
*/
const FEATURE_LENGTH_SECONDS = 6000

let testApp: TestApp
let authToken: string
let server
let videoRepository: Repository<Video>

const api = (method: 'get' | 'post' | 'put' | 'patch' | 'delete', url: string) =>
  request(server)[method](url).set('Authorization', `Bearer ${authToken}`)

async function waitForIdleState(timeoutMs = 60000): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 250))

  const startTime = Date.now()
  while (Date.now() - startTime < timeoutMs) {
    const res = await api('get', '/api/v1/index/state')
    if (res.body?.state === IndexingStates.IDLE) {
      return
    }
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
  throw new Error(`Indexing service did not become idle within ${timeoutMs}ms`)
}

// Plays a video by making the queue the server tracks the position in
const startPlaying = async (videoIds: string[]) => {
  const res = await api('post', '/api/v1/playback-queues')
    .send({
      type: 'static',
      staticItems: videoIds.map((videoId) => ({ mediaType: 'video', mediaId: videoId })),
    })
    .expect(201)

  return res.body
}

const reportProgress = (queueItemId: string, videoId: string, seconds: number) =>
  api('patch', '/api/v1/cinema/history').send({ queueItemId, videoId, seconds })

const findShow = async (title: string) => {
  const res = await api('get', `/api/v1/cinema/shows?take=100&q=${encodeURIComponent(title)}`).expect(200)
  return res.body[0].find((show) => show.title === title)
}

const findMovieVideoId = async (title: string) => {
  const list = await api('get', `/api/v1/cinema/movies?take=100&q=${encodeURIComponent(title)}`).expect(200)
  const movie = list.body[0].find((item) => item.title === title)
  const detail = await api('get', `/api/v1/cinema/movie/${movie.movieId}`).expect(200)

  return { movieId: movie.movieId, videoId: detail.body.versions[0].parts[0].videoId }
}

const sampleShowEpisodes = async () => {
  const show = await findShow('Sample Show')
  const res = await api('get', `/api/v1/cinema/show/${show.tvShowId}/episodes?take=100`).expect(200)

  return { show, episodes: res.body[0] }
}

beforeAll(async () => {
  /* eslint-disable turbo/no-undeclared-env-vars -- the indexer reads the library roots from the environment */
  process.env.MOVIES_DIR = MOVIES_FIXTURES_DIR
  process.env.TV_DIR = TV_FIXTURES_DIR
  /* eslint-enable turbo/no-undeclared-env-vars */

  testApp = await createTestApp()
  server = testApp.app.getHttpServer()
  videoRepository = testApp.moduleRef.get(getRepositoryToken(Video))

  await request(server)
    .post('/api/v1/setup')
    .send({ serverName: 'Cinema History Test Server', theme: 'dark', sendAnonymousUsageData: false })

  const userService = testApp.moduleRef.get(UserService)
  const guestAccount = await userService.getGuestAccount()

  const loginRes = await request(server)
    .post('/api/v1/auth/login')
    .set('cardinal-app', 'admin')
    .send({ userId: guestAccount.userId })
    .expect(201)

  authToken = loginRes.body.JWT

  await api('post', '/api/v1/index/run')
    .send({ type: RunType.FULL, indexMusic: false, indexPhotos: false, indexMovies: true, indexTV: true })

  await waitForIdleState()

  await videoRepository
    .createQueryBuilder()
    .update(Video)
    .set({ durationSeconds: FEATURE_LENGTH_SECONDS })
    .execute()
}, 180000)

afterAll(async () => {
  /* eslint-disable turbo/no-undeclared-env-vars -- undoing the beforeAll */
  delete process.env.MOVIES_DIR
  delete process.env.TV_DIR
  /* eslint-enable turbo/no-undeclared-env-vars */
  await waitForBackgroundJobs(testApp)
  await destroyTestApp(testApp)
}, 90000)

afterEach(async () => {
  await api('delete', '/api/v1/cinema/history').send({ all: true })
})

// -------------------------------------------------------------------------
// Recording progress
// -------------------------------------------------------------------------

describe('PATCH /cinema/history', () => {
  it('records the position against the queue item, and upserts it on the next report', async () => {
    const { videoId } = await findMovieVideoId('Sample Movie')
    const queue = await startPlaying([videoId])
    const queueItemId = queue.items[0].queueItemId

    const first = await reportProgress(queueItemId, videoId, 120).expect(200)
    expect(first.body.positionSeconds).toBe(120)
    expect(first.body.completed).toBe(false)

    const second = await reportProgress(queueItemId, videoId, 300).expect(200)
    expect(second.body.playbackEntryId).toBe(first.body.playbackEntryId)
    expect(second.body.positionSeconds).toBe(300)

    const history = await api('get', '/api/v1/cinema/history?take=100').expect(200)
    expect(history.body[1]).toBe(1)
  })

  it('denormalizes the movie onto the entry', async () => {
    const { movieId, videoId } = await findMovieVideoId('Sample Movie')
    const queue = await startPlaying([videoId])

    await reportProgress(queue.items[0].queueItemId, videoId, 120).expect(200)

    const history = await api('get', '/api/v1/cinema/history?take=100').expect(200)
    expect(history.body[0][0].movie.movieId).toBe(movieId)
  })

  it('counts a viewing as watched from 90% onwards, and never un-watches it', async () => {
    const { videoId } = await findMovieVideoId('Sample Movie')
    const queue = await startPlaying([videoId])
    const queueItemId = queue.items[0].queueItemId

    const before = await reportProgress(queueItemId, videoId, FEATURE_LENGTH_SECONDS * 0.89).expect(200)
    expect(before.body.completed).toBe(false)

    const at = await reportProgress(queueItemId, videoId, FEATURE_LENGTH_SECONDS * 0.9).expect(200)
    expect(at.body.completed).toBe(true)

    const rewound = await reportProgress(queueItemId, videoId, 30).expect(200)
    expect(rewound.body.completed).toBe(true)
    expect(rewound.body.positionSeconds).toBe(30)
  })

  it('snaps a position past 99.1% to a full play', async () => {
    const { videoId } = await findMovieVideoId('Sample Movie')
    const queue = await startPlaying([videoId])

    const res = await reportProgress(queue.items[0].queueItemId, videoId, FEATURE_LENGTH_SECONDS).expect(200)
    expect(res.body.progress).toBe(1)
  })

  it('is a second viewing when the same video is played from a new queue', async () => {
    const { videoId } = await findMovieVideoId('Sample Movie')

    const first = await startPlaying([videoId])
    await reportProgress(first.items[0].queueItemId, videoId, 120).expect(200)

    const second = await startPlaying([videoId])
    await reportProgress(second.items[0].queueItemId, videoId, 120).expect(200)

    const history = await api('get', '/api/v1/cinema/history?take=100').expect(200)
    expect(history.body[1]).toBe(2)
  })

  it('refuses a queue item that references another video', async () => {
    const sample = await findMovieVideoId('Sample Movie')
    const collide = await findMovieVideoId('Collide')
    const queue = await startPlaying([sample.videoId])

    await reportProgress(queue.items[0].queueItemId, collide.videoId, 10).expect(400)
  })

  it('404s an unknown queue item', async () => {
    const { videoId } = await findMovieVideoId('Sample Movie')

    await reportProgress('not-a-queue-item', videoId, 10).expect(404)
  })
})

describe('DELETE /cinema/history', () => {
  it('deletes the named entries and nothing else', async () => {
    const sample = await findMovieVideoId('Sample Movie')
    const collide = await findMovieVideoId('Collide')

    const first = await startPlaying([sample.videoId])
    const entry = await reportProgress(first.items[0].queueItemId, sample.videoId, 120).expect(200)

    const second = await startPlaying([collide.videoId])
    await reportProgress(second.items[0].queueItemId, collide.videoId, 120).expect(200)

    await api('delete', '/api/v1/cinema/history').send({ ids: [entry.body.playbackEntryId] }).expect(200)

    const history = await api('get', '/api/v1/cinema/history?take=100').expect(200)
    expect(history.body[1]).toBe(1)
    expect(history.body[0][0].movie.movieId).toBe(collide.movieId)
  })

  it('400s when it is told neither what to delete nor to delete everything', async () => {
    await api('delete', '/api/v1/cinema/history').send({}).expect(400)
  })
})

// -------------------------------------------------------------------------
// Continue watching
// -------------------------------------------------------------------------

describe('GET /cinema/history/continue-watching', () => {
  it('lists what was started and not finished, newest first', async () => {
    const sample = await findMovieVideoId('Sample Movie')
    const collide = await findMovieVideoId('Collide')

    const first = await startPlaying([sample.videoId])
    await reportProgress(first.items[0].queueItemId, sample.videoId, 120).expect(200)

    const second = await startPlaying([collide.videoId])
    await reportProgress(second.items[0].queueItemId, collide.videoId, 120).expect(200)

    const res = await api('get', '/api/v1/cinema/history/continue-watching?take=100').expect(200)

    expect(res.body[1]).toBe(2)
    expect(res.body[0][0].movie.movieId).toBe(collide.movieId)
    expect(res.body[0][1].movie.movieId).toBe(sample.movieId)
  })

  it('keeps out anything under a minute of watching', async () => {
    const { videoId } = await findMovieVideoId('Sample Movie')
    const queue = await startPlaying([videoId])

    await reportProgress(queue.items[0].queueItemId, videoId, 30).expect(200)

    const res = await api('get', '/api/v1/cinema/history/continue-watching?take=100').expect(200)
    expect(res.body[1]).toBe(0)
  })

  it('drops a title once it is finished', async () => {
    const { videoId } = await findMovieVideoId('Sample Movie')
    const queue = await startPlaying([videoId])
    const queueItemId = queue.items[0].queueItemId

    await reportProgress(queueItemId, videoId, 120).expect(200)
    expect((await api('get', '/api/v1/cinema/history/continue-watching?take=100')).body[1]).toBe(1)

    await reportProgress(queueItemId, videoId, FEATURE_LENGTH_SECONDS * 0.95).expect(200)
    expect((await api('get', '/api/v1/cinema/history/continue-watching?take=100')).body[1]).toBe(0)
  })

  it('shows one entry per title however many times it was started', async () => {
    const { videoId } = await findMovieVideoId('Sample Movie')

    const first = await startPlaying([videoId])
    await reportProgress(first.items[0].queueItemId, videoId, 120).expect(200)

    const second = await startPlaying([videoId])
    await reportProgress(second.items[0].queueItemId, videoId, 300).expect(200)

    const res = await api('get', '/api/v1/cinema/history/continue-watching?take=100').expect(200)

    expect(res.body[1]).toBe(1)
    expect(res.body[0][0].positionSeconds).toBe(300)
  })
})

// -------------------------------------------------------------------------
// Next up
// -------------------------------------------------------------------------

describe('GET /cinema/history/next-up', () => {
  const finish = async (videoId: string) => {
    const queue = await startPlaying([videoId])
    await reportProgress(queue.items[0].queueItemId, videoId, FEATURE_LENGTH_SECONDS * 0.95).expect(200)
  }

  it('returns nothing until an episode has been finished', async () => {
    const res = await api('get', '/api/v1/cinema/history/next-up?take=100').expect(200)
    expect(res.body[1]).toBe(0)
  })

  it('offers the episode after the one that was finished', async () => {
    const { show, episodes } = await sampleShowEpisodes()
    const first = episodes.find((episode) => episode.seasonNumber === 1 && episode.number === 1)

    await finish(first.videos[0].videoId)

    const res = await api('get', '/api/v1/cinema/history/next-up?take=100').expect(200)

    expect(res.body[1]).toBe(1)
    expect(res.body[0][0].show.tvShowId).toBe(show.tvShowId)
    expect(res.body[0][0].episode.number).toBe(2)
    expect(res.body[0][0].seasonNumber).toBe(1)
    expect(res.body[0][0].videoId).toBeTruthy()
  })

  it('treats a file covering two episodes as both of them', async () => {
    const { episodes } = await sampleShowEpisodes()
    const span = episodes.find((episode) => episode.seasonNumber === 1 && episode.number === 3)

    expect(span.endNumber).toBe(4)

    for (const number of [1, 2]) {
      await finish(episodes.find((episode) => episode.seasonNumber === 1 && episode.number === number).videos[0].videoId)
    }
    await finish(span.videos[0].videoId)

    const res = await api('get', '/api/v1/cinema/history/next-up?take=100').expect(200)

    expect(res.body[0][0].episode.number).toBe(5)
  })

  it('never offers a special, and drops the show once nothing is left', async () => {
    const { episodes } = await sampleShowEpisodes()

    for (const episode of episodes.filter((item) => item.seasonNumber === 1)) {
      await finish(episode.videos[0].videoId)
    }

    const res = await api('get', '/api/v1/cinema/history/next-up?take=100').expect(200)
    expect(res.body[1]).toBe(0)
  })

  it('builds the queue that plays the rest of the season from here', async () => {
    const { show, episodes } = await sampleShowEpisodes()

    await finish(episodes.find((episode) => episode.seasonNumber === 1 && episode.number === 1).videos[0].videoId)

    const nextUp = await api('get', '/api/v1/cinema/history/next-up?take=100').expect(200)
    const startFrom = nextUp.body[0][0]

    const season = await api('get', `/api/v1/cinema/show/${show.tvShowId}/episodes?season=1&take=100`).expect(200)
    const remaining = season.body[0]
      .filter((episode) => episode.number >= startFrom.episode.number)
      .flatMap((episode) => episode.videos.map((video) => video.videoId))

    const queue = await startPlaying(remaining)

    expect(queue.items).toHaveLength(remaining.length)
    expect(queue.items.every((item) => item.mediaType === 'video')).toBe(true)
  })
})

// -------------------------------------------------------------------------
// The queue's own use of cinema history
// -------------------------------------------------------------------------

describe('Play Next resolves the user\'s position from cinema history', () => {
  it('inserts behind the video the user most recently played, not at the end', async () => {
    const { episodes } = await sampleShowEpisodes()
    const season = episodes.filter((episode) => episode.seasonNumber === 1)

    const [first, second, third] = season.map((episode) => episode.videos[0].videoId)
    const queue = await startPlaying([first, second])

    await reportProgress(queue.items[0].queueItemId, first, 120).expect(200)

    await api('post', `/api/v1/playback-queues/${queue.queueId}/extend`)
      .send({ insert: 'next', items: [{ mediaType: 'video', mediaId: third }] })
      .expect(201)

    const items = await api('get', `/api/v1/playback-queues/${queue.queueId}/items?leading=50`).expect(200)

    expect(items.body[0].map((item) => item.mediaId)).toEqual([first, third, second])
  })

  it('appends at the end when nothing in the queue has been played', async () => {
    const { episodes } = await sampleShowEpisodes()
    const season = episodes.filter((episode) => episode.seasonNumber === 1)

    const [first, second, third] = season.map((episode) => episode.videos[0].videoId)
    const queue = await startPlaying([first, second])

    await api('post', `/api/v1/playback-queues/${queue.queueId}/extend`)
      .send({ insert: 'next', items: [{ mediaType: 'video', mediaId: third }] })
      .expect(201)

    const items = await api('get', `/api/v1/playback-queues/${queue.queueId}/items?leading=50`).expect(200)

    expect(items.body[0].map((item) => item.mediaId)).toEqual([first, second, third])
  })
})

// -------------------------------------------------------------------------
// The per-item facts the browsing pages show
// -------------------------------------------------------------------------

describe('watch state on the catalogue endpoints', () => {
  it('marks a finished movie as watched and filters on it', async () => {
    const { movieId, videoId } = await findMovieVideoId('Sample Movie')
    const queue = await startPlaying([videoId])

    await reportProgress(queue.items[0].queueItemId, videoId, FEATURE_LENGTH_SECONDS * 0.95).expect(200)

    const watched = await api('get', '/api/v1/cinema/movies?take=100&watched=true').expect(200)
    expect(watched.body[0].map((movie) => movie.movieId)).toEqual([movieId])

    const unwatched = await api('get', '/api/v1/cinema/movies?take=100&watched=false').expect(200)
    expect(unwatched.body[0].some((movie) => movie.movieId === movieId)).toBe(false)
    expect(unwatched.body[1]).toBeGreaterThan(0)
  })

  it('offers the movie detail a resume position', async () => {
    const { movieId, videoId } = await findMovieVideoId('Sample Movie')
    const queue = await startPlaying([videoId])

    await reportProgress(queue.items[0].queueItemId, videoId, 300).expect(200)

    const res = await api('get', `/api/v1/cinema/movie/${movieId}`).expect(200)

    expect(res.body.resume.videoId).toBe(videoId)
    expect(res.body.resume.positionSeconds).toBe(300)
    expect(res.body.resume.completed).toBe(false)
  })

  it('counts the finished episodes on the show\'s seasons', async () => {
    const { show, episodes } = await sampleShowEpisodes()
    const first = episodes.find((episode) => episode.seasonNumber === 1 && episode.number === 1)

    const queue = await startPlaying([first.videos[0].videoId])
    await reportProgress(queue.items[0].queueItemId, first.videos[0].videoId, FEATURE_LENGTH_SECONDS * 0.95).expect(200)

    const res = await api('get', `/api/v1/cinema/show/${show.tvShowId}`).expect(200)
    const seasonOne = res.body.seasons.find((season) => season.number === 1)

    expect(seasonOne.watchedCount).toBe(1)
  })

  it('carries each episode\'s progress on the season listing', async () => {
    const { show, episodes } = await sampleShowEpisodes()
    const first = episodes.find((episode) => episode.seasonNumber === 1 && episode.number === 1)

    const queue = await startPlaying([first.videos[0].videoId])
    await reportProgress(queue.items[0].queueItemId, first.videos[0].videoId, 300).expect(200)

    const res = await api('get', `/api/v1/cinema/show/${show.tvShowId}/episodes?season=1&take=100`).expect(200)
    const listed = res.body[0].find((episode) => episode.number === 1)

    expect(listed.progress.positionSeconds).toBe(300)
    expect(listed.progress.completed).toBe(false)
  })
})
