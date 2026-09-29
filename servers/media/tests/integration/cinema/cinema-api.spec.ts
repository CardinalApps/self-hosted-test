import * as path from 'path'
import * as request from 'supertest'
import { getRepositoryToken } from '@nestjs/typeorm'
import { Repository } from 'typeorm'

import { createTestApp, destroyTestApp, waitForBackgroundJobs, TestApp } from '../../helpers/create-app'
import { UserService } from '../../../src/modules/user/user.service'
import { IndexingStates, RunType } from '../../../src/modules/indexing/enums'
import { CinemaArtwork } from '../../../src/modules/cinema/cinema-artwork.entity'
import { CinemaArtworkKind, CinemaArtworkOwnerType, CinemaArtworkSource } from '../../../src/modules/cinema/enums'

const MOVIES_FIXTURES_DIR = path.resolve(__dirname, '../../fixtures/movies')
const TV_FIXTURES_DIR = path.resolve(__dirname, '../../fixtures/tv')

let testApp: TestApp
let authToken: string
let server

const api = (method: 'get' | 'post' | 'put' | 'patch' | 'delete', url: string) =>
  request(server)[method](url).set('Authorization', `Bearer ${authToken}`)

/**
 * Polls the indexing state endpoint until the service is idle.
 */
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

const findMovie = async (title: string) => {
  const res = await api('get', `/api/v1/cinema/movies?take=100&q=${encodeURIComponent(title)}`).expect(200)
  return res.body[0].find((movie) => movie.title === title)
}

const findShow = async (title: string) => {
  const res = await api('get', `/api/v1/cinema/shows?take=100&q=${encodeURIComponent(title)}`).expect(200)
  return res.body[0].find((show) => show.title === title)
}

beforeAll(async () => {
  /* eslint-disable turbo/no-undeclared-env-vars -- the indexer reads the library roots from the environment */
  process.env.MOVIES_DIR = MOVIES_FIXTURES_DIR
  process.env.TV_DIR = TV_FIXTURES_DIR
  /* eslint-enable turbo/no-undeclared-env-vars */

  testApp = await createTestApp()
  server = testApp.app.getHttpServer()

  await request(server)
    .post('/api/v1/setup')
    .send({ serverName: 'Cinema API Test Server', theme: 'dark', sendAnonymousUsageData: false })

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
}, 180000)

afterAll(async () => {
  /* eslint-disable turbo/no-undeclared-env-vars -- undoing the beforeAll */
  delete process.env.MOVIES_DIR
  delete process.env.TV_DIR
  /* eslint-enable turbo/no-undeclared-env-vars */
  await waitForBackgroundJobs(testApp)
  await destroyTestApp(testApp)
}, 90000)

// -------------------------------------------------------------------------
// Lists
// -------------------------------------------------------------------------

describe('GET /cinema/counts', () => {
  it('reports the size of the catalogue', async () => {
    const res = await api('get', '/api/v1/cinema/counts').expect(200)

    expect(res.body.movies).toBeGreaterThan(0)
    expect(res.body.shows).toBeGreaterThan(0)
    expect(res.body.episodes).toBeGreaterThan(0)
    expect(res.body.unsorted).toBeGreaterThan(0)
  })

  /*
    The fixtures hold show folders whose files carry no episode marker, which the indexer
    still gives a TvShow row. Those shows have nothing to list, so counting the table would
    promise the client more shows than any page of /cinema/shows can ever hand back.
  */
  it('does not count a show folder that holds only an unsorted file', async () => {
    const unsortedShow = await findShow('Unsorted Show')
    expect(unsortedShow).toBeUndefined()

    const counts = await api('get', '/api/v1/cinema/counts').expect(200)
    const shows = await api('get', '/api/v1/cinema/shows?take=100').expect(200)

    expect(counts.body.shows).toBe(shows.body[1])
    expect(shows.body[0].some((show) => show.title === 'Unsorted Show')).toBe(false)
  })

  it('counts exactly the episodes and movies the lists can return', async () => {
    const counts = await api('get', '/api/v1/cinema/counts').expect(200)

    const episodes = await api('get', '/api/v1/cinema/episodes?take=200').expect(200)
    const movies = await api('get', '/api/v1/cinema/movies?take=200').expect(200)
    const unsorted = await api('get', '/api/v1/cinema/unsorted?take=200').expect(200)

    expect(counts.body.episodes).toBe(episodes.body[1])
    expect(counts.body.movies).toBe(movies.body[1])
    expect(counts.body.unsorted).toBe(unsorted.body[1])
  })
})

describe('GET /cinema/movies', () => {
  it('returns a rows and total pair', async () => {
    const res = await api('get', '/api/v1/cinema/movies?take=5').expect(200)

    expect(Array.isArray(res.body)).toBe(true)
    expect(res.body[0].length).toBeLessThanOrEqual(5)
    expect(res.body[1]).toBeGreaterThan(5)
  })

  it('does not repeat a movie that has several versions', async () => {
    const res = await api('get', '/api/v1/cinema/movies?take=100').expect(200)
    const grouped = res.body[0].filter((movie) => movie.title === 'Grouped Movie')

    expect(grouped).toHaveLength(1)
  })

  it('searches the title', async () => {
    const res = await api('get', '/api/v1/cinema/movies?take=100&q=space').expect(200)

    expect(res.body[0].length).toBeGreaterThan(0)
    expect(res.body[0].every((movie) => movie.title.toLowerCase().includes('space'))).toBe(true)
  })

  it('sorts by year', async () => {
    const res = await api('get', '/api/v1/cinema/movies?take=100&orderBy=year&order=ASC').expect(200)
    const years = res.body[0].map((movie) => movie.year).filter((year) => year !== null)

    expect([...years].sort((a, b) => a - b)).toEqual(years)
  })

  it('carries the per-user watched flag', async () => {
    const res = await api('get', '/api/v1/cinema/movies?take=1').expect(200)

    expect(res.body[0][0]).toHaveProperty('watched', false)
  })

  it('returns nothing for a library that holds no movies', async () => {
    const created = await api('post', '/api/v1/library')
      .send({ name: 'TV only', paths: [TV_FIXTURES_DIR] })
      .expect(201)

    const res = await api('get', `/api/v1/cinema/movies?take=100&libraries=${created.body.libraryId}`).expect(200)

    expect(res.body[1]).toBe(0)
  })

  it('returns the movies under a library that holds them', async () => {
    const created = await api('post', '/api/v1/library')
      .send({ name: 'Movies only', paths: [MOVIES_FIXTURES_DIR] })
      .expect(201)

    const res = await api('get', `/api/v1/cinema/movies?take=100&libraries=${created.body.libraryId}`).expect(200)

    expect(res.body[1]).toBeGreaterThan(0)
  })
})

describe('GET /cinema/shows', () => {
  it('returns a rows and total pair', async () => {
    const res = await api('get', '/api/v1/cinema/shows?take=100').expect(200)

    expect(res.body[0].length).toBeGreaterThan(0)
    expect(res.body[1]).toBe(res.body[0].length)
  })

  it('returns nothing for a library that holds no shows', async () => {
    const created = await api('post', '/api/v1/library')
      .send({ name: 'Movies only for shows', paths: [MOVIES_FIXTURES_DIR] })
      .expect(201)

    const res = await api('get', `/api/v1/cinema/shows?take=100&libraries=${created.body.libraryId}`).expect(200)

    expect(res.body[1]).toBe(0)
  })
})

describe('GET /cinema/episodes', () => {
  it('returns episodes across every show, newest first', async () => {
    const res = await api('get', '/api/v1/cinema/episodes?take=100').expect(200)

    expect(res.body[1]).toBeGreaterThan(0)
    expect(res.body[0].every((episode) => !!episode.season?.show)).toBe(true)
  })

  it('scopes to one show', async () => {
    const show = await findShow('Sample Show')
    const res = await api('get', `/api/v1/cinema/episodes?take=100&show=${show.tvShowId}`).expect(200)

    expect(res.body[1]).toBeGreaterThan(0)
    expect(res.body[0].every((episode) => episode.season.show.tvShowId === show.tvShowId)).toBe(true)
  })
})

describe('GET /cinema/tv/recently-added', () => {
  // Every fixture show arrived whole in the one run, so each is news as a series rather than as its episodes
  it('shows each show that arrived whole as one series card', async () => {
    const shows = await api('get', '/api/v1/cinema/shows?take=100').expect(200)
    const res = await api('get', '/api/v1/cinema/tv/recently-added?take=100').expect(200)

    expect(res.body[1]).toBe(shows.body[1])
    expect(res.body[0].every((item) => item.kind === 'series' && !!item.show?.tvShowId)).toBe(true)
    expect(res.body[0].every((item) => item.season === null && item.episode === null)).toBe(true)
  })

  // This suite doesn't run the artwork job, so the poster row is written the way the job would write it
  it('names the poster to show, so the client never guesses at artwork that is not there', async () => {
    const show = await findShow('Sample Show')
    const artworkRepository: Repository<CinemaArtwork> = testApp.moduleRef.get(getRepositoryToken(CinemaArtwork))
    const poster = await artworkRepository.save(artworkRepository.create({
      ownerType: CinemaArtworkOwnerType.SHOW,
      ownerId: show.tvShowId,
      kind: CinemaArtworkKind.POSTER,
      source: CinemaArtworkSource.SIDECAR,
      size: 'small_nocrop',
      relativeSrc: 'cinema-artwork/test-poster.jpg',
    }))

    try {
      const res = await api('get', '/api/v1/cinema/tv/recently-added?take=100').expect(200)
      const card = res.body[0].find((item) => item.show.tvShowId === show.tvShowId)
      const bare = res.body[0].find((item) => item.show.tvShowId !== show.tvShowId)

      expect(card.poster).toEqual({ ownerType: 'show', ownerId: show.tvShowId })
      expect(card.episodeCount).toBeGreaterThan(1)
      expect(bare.poster).toBeNull()
    } finally {
      await artworkRepository.remove(poster)
    }
  })

  it('pages over cards, not episodes', async () => {
    const all = await api('get', '/api/v1/cinema/tv/recently-added?take=100').expect(200)
    const page = await api('get', '/api/v1/cinema/tv/recently-added?take=1&skip=1').expect(200)

    expect(page.body[1]).toBe(all.body[1])
    expect(page.body[0]).toHaveLength(1)
    expect(page.body[0][0].show.tvShowId).toBe(all.body[0][1].show.tvShowId)
  })
})

describe('GET /cinema/genres', () => {
  it('returns a rows and total pair with counts on each row', async () => {
    const res = await api('get', '/api/v1/cinema/genres?take=100').expect(200)

    expect(Array.isArray(res.body[0])).toBe(true)
    expect(typeof res.body[1]).toBe('number')

    for (const genre of res.body[0]) {
      expect(genre).toHaveProperty('movieCount')
      expect(genre).toHaveProperty('showCount')
    }
  })
})

describe('GET /cinema/unsorted', () => {
  it('lists the files whose names did not say what they are', async () => {
    const res = await api('get', '/api/v1/cinema/unsorted?take=100').expect(200)

    expect(res.body[1]).toBeGreaterThan(0)
    expect(res.body[0][0]).toHaveProperty('videoId')
    expect(res.body[0][0]).toHaveProperty('fileName')
  })
})

// -------------------------------------------------------------------------
// Details
// -------------------------------------------------------------------------

describe('GET /cinema/movie/:id', () => {
  it('embeds the versions, the extras, the artwork and the resume state', async () => {
    const movie = await findMovie('Sample Movie')
    const res = await api('get', `/api/v1/cinema/movie/${movie.movieId}`).expect(200)

    expect(res.body.versions).toHaveLength(1)
    expect(res.body.versions[0].parts).toHaveLength(1)
    expect(res.body.versions[0].parts[0].video).toHaveProperty('container')
    expect(res.body.versions[0].parts[0].video).toHaveProperty('streams')
    expect(res.body.versions[0].parts[0].video).toHaveProperty('chapters')
    expect(res.body.extras.length).toBeGreaterThan(0)
    expect(res.body.artwork).toBeDefined()
    expect(res.body.resume).toBeNull()
  })

  it('lists the sidecar subtitles of each version live', async () => {
    const movie = await findMovie('Sample Movie')
    const res = await api('get', `/api/v1/cinema/movie/${movie.movieId}`).expect(200)
    const subtitles = res.body.versions[0].parts[0].subtitles

    expect(subtitles.length).toBeGreaterThanOrEqual(2)
    expect(subtitles.some((subtitle) => subtitle.isForced)).toBe(true)
    expect(subtitles.every((subtitle) => subtitle.language === 'en')).toBe(true)
  })

  it('keeps two resolutions of one movie as two versions', async () => {
    const movie = await findMovie('Grouped Movie')
    const res = await api('get', `/api/v1/cinema/movie/${movie.movieId}`).expect(200)

    expect(res.body.versions).toHaveLength(2)
    expect(res.body.versions.every((version) => version.parts.length === 1)).toBe(true)
  })

  it('keeps the parts of one movie together in one version', async () => {
    const movie = await findMovie('Two Parter')
    const res = await api('get', `/api/v1/cinema/movie/${movie.movieId}`).expect(200)

    expect(res.body.versions).toHaveLength(1)
    expect(res.body.versions[0].parts).toHaveLength(2)
    expect(res.body.versions[0].parts.map((part) => part.partNumber)).toEqual([1, 2])
  })

  it('tells the client about the file without telling it where the file is', async () => {
    const movie = await findMovie('Sample Movie')
    const res = await api('get', `/api/v1/cinema/movie/${movie.movieId}`).expect(200)
    const { file } = res.body.versions[0].parts[0].video

    expect(file).not.toHaveProperty('absolutePath')
    expect(file).toMatchObject({
      relativePath: expect.any(String),
      extension: expect.any(String),
      size: expect.any(Number),
      fileId: expect.any(String),
    })
    expect(JSON.stringify(res.body)).not.toContain(MOVIES_FIXTURES_DIR)
  })

  it('404s for an unknown movie', async () => {
    await api('get', '/api/v1/cinema/movie/does-not-exist').expect(404)
  })
})

describe('GET /cinema/show/:id', () => {
  it('embeds the seasons with their episode and watched counts, specials last', async () => {
    const show = await findShow('Sample Show')
    const res = await api('get', `/api/v1/cinema/show/${show.tvShowId}`).expect(200)

    expect(res.body.seasons.length).toBeGreaterThan(1)
    expect(res.body.seasons[res.body.seasons.length - 1].number).toBe(0)

    for (const season of res.body.seasons) {
      expect(season).toHaveProperty('episodeCount')
      expect(season).toHaveProperty('watchedCount', 0)
    }
  })
})

describe('GET /cinema/show/:id/episodes', () => {
  it('returns the episodes of one season with their playable videos', async () => {
    const show = await findShow('Sample Show')
    const res = await api('get', `/api/v1/cinema/show/${show.tvShowId}/episodes?season=1&take=100`).expect(200)

    expect(res.body[0].length).toBeGreaterThan(0)
    expect(res.body[0].every((episode) => episode.seasonNumber === 1)).toBe(true)
    expect(res.body[0].every((episode) => episode.videos.length > 0)).toBe(true)
    expect(res.body[0].every((episode) => episode.progress === null)).toBe(true)
  })

  it('returns every season when none is named', async () => {
    const show = await findShow('Sample Show')
    const scoped = await api('get', `/api/v1/cinema/show/${show.tvShowId}/episodes?season=1&take=100`).expect(200)
    const all = await api('get', `/api/v1/cinema/show/${show.tvShowId}/episodes?take=100`).expect(200)

    expect(all.body[1]).toBeGreaterThan(scoped.body[1])
  })
})

describe('GET /cinema/episode/:id', () => {
  it('embeds the episode\'s videos the way the movie detail does', async () => {
    const show = await findShow('Sample Show')
    const episodes = await api('get', `/api/v1/cinema/show/${show.tvShowId}/episodes?season=1&take=100`).expect(200)
    const episode = episodes.body[0][0]

    const res = await api('get', `/api/v1/cinema/episode/${episode.tvEpisodeId}`).expect(200)

    expect(res.body.show.tvShowId).toBe(show.tvShowId)
    expect(res.body.season.number).toBe(1)
    expect(res.body.versions.length).toBeGreaterThan(0)
    expect(res.body.versions[0].parts[0].video).toHaveProperty('streams')
    expect(res.body.resume).toBeNull()
  })
})

// -------------------------------------------------------------------------
// Videos, subtitles and streaming
// -------------------------------------------------------------------------

describe('GET /cinema/videos', () => {
  it('hydrates videos with their movie context, in the order they were asked for', async () => {
    const movie = await findMovie('Two Parter')
    const detail = await api('get', `/api/v1/cinema/movie/${movie.movieId}`).expect(200)
    const ids = detail.body.versions[0].parts.map((part) => part.videoId).reverse()

    const res = await api('get', `/api/v1/cinema/videos?ids=${ids.join(',')}`).expect(200)

    expect(res.body.map((item) => item.videoId)).toEqual(ids)
    expect(res.body.every((item) => item.movie?.movieId === movie.movieId)).toBe(true)
    expect(res.body.every((item) => item.episode === null)).toBe(true)
  })

  it('does not hand the client the server\'s own paths', async () => {
    const movie = await findMovie('Sample Movie')
    const detail = await api('get', `/api/v1/cinema/movie/${movie.movieId}`).expect(200)
    const videoId = detail.body.versions[0].parts[0].videoId

    const res = await api('get', `/api/v1/cinema/videos?ids=${videoId}`).expect(200)

    expect(res.body[0].video.file).not.toHaveProperty('absolutePath')
    expect(JSON.stringify(res.body)).not.toContain(MOVIES_FIXTURES_DIR)
  })

  it('hydrates videos with their episode context', async () => {
    const show = await findShow('Sample Show')
    const episodes = await api('get', `/api/v1/cinema/show/${show.tvShowId}/episodes?season=1&take=1`).expect(200)
    const videoId = episodes.body[0][0].videos[0].videoId

    const res = await api('get', `/api/v1/cinema/videos?ids=${videoId}`).expect(200)

    expect(res.body[0].show.tvShowId).toBe(show.tvShowId)
    expect(res.body[0].season.number).toBe(1)
    expect(res.body[0].episode).not.toBeNull()
  })
})

describe('GET /cinema/subtitles/:videoId', () => {
  let subtitleVideoId: string
  let subtitleFile: string

  beforeAll(async () => {
    const movie = await findMovie('Sample Movie')
    const detail = await api('get', `/api/v1/cinema/movie/${movie.movieId}`).expect(200)

    subtitleVideoId = detail.body.versions[0].parts[0].videoId
    subtitleFile = detail.body.versions[0].parts[0].subtitles.find((subtitle) => !subtitle.isForced).file
  })

  it('serves a sidecar subtitle as WebVTT', async () => {
    const res = await api('get', `/api/v1/cinema/subtitles/${subtitleVideoId}?file=${encodeURIComponent(subtitleFile)}`)
      .expect(200)

    expect(res.headers['content-type']).toContain('text/vtt')
    expect(res.text.startsWith('WEBVTT')).toBe(true)
  })

  it.each([
    '../../../../etc/passwd',
    '..%2F..%2Fetc%2Fpasswd',
    'poster.jpg',
    'Another Movie (2019).en.srt',
  ])('refuses %s', async (file) => {
    await api('get', `/api/v1/cinema/subtitles/${subtitleVideoId}?file=${encodeURIComponent(file)}`).expect(404)
  })

  it('400s without a file', async () => {
    await api('get', `/api/v1/cinema/subtitles/${subtitleVideoId}`).expect(400)
  })
})

describe('GET /cinema/movie/stream/:videoId', () => {
  let videoId: string
  let size: number

  beforeAll(async () => {
    const movie = await findMovie('Sample Movie')
    const detail = await api('get', `/api/v1/cinema/movie/${movie.movieId}`).expect(200)

    videoId = detail.body.versions[0].parts[0].videoId
    size = detail.body.versions[0].parts[0].video.file.size
  })

  it('serves the whole file with the container\'s own content type', async () => {
    const res = await api('get', `/api/v1/cinema/movie/stream/${videoId}`).expect(200)

    expect(res.headers['content-type']).toBe('video/mp4')
    expect(res.headers['accept-ranges']).toBe('bytes')
    expect(Number(res.headers['content-length'])).toBe(size)
  })

  it('serves a byte range as a 206', async () => {
    const res = await api('get', `/api/v1/cinema/movie/stream/${videoId}`)
      .set('Range', 'bytes=0-99')
      .expect(206)

    expect(res.headers['content-type']).toBe('video/mp4')
    expect(res.headers['content-range']).toBe(`bytes 0-99/${size}`)
    expect(Number(res.headers['content-length'])).toBe(100)
  })

  it('serves the suffix range players use to find the trailing moov', async () => {
    const res = await api('get', `/api/v1/cinema/movie/stream/${videoId}`)
      .set('Range', 'bytes=-1024')
      .expect(206)

    const expectedLength = Math.min(1024, size)

    expect(res.headers['content-range']).toBe(`bytes ${size - expectedLength}-${size - 1}/${size}`)
    expect(Number(res.headers['content-length'])).toBe(expectedLength)
  })

  it('416s an unsatisfiable range and says how big the file is', async () => {
    const res = await api('get', `/api/v1/cinema/movie/stream/${videoId}`)
      .set('Range', `bytes=${size + 5000}-`)
      .expect(416)

    expect(res.headers['content-range']).toBe(`bytes */${size}`)
  })

  it('refuses to serve an episode through the movie endpoint', async () => {
    const show = await findShow('Sample Show')
    const episodes = await api('get', `/api/v1/cinema/show/${show.tvShowId}/episodes?season=1&take=1`).expect(200)

    await api('get', `/api/v1/cinema/movie/stream/${episodes.body[0][0].videos[0].videoId}`).expect(404)
  })
})

describe('GET /cinema/episode/stream/:videoId', () => {
  it('serves an episode with Range support', async () => {
    const show = await findShow('Sample Show')
    const episodes = await api('get', `/api/v1/cinema/show/${show.tvShowId}/episodes?season=1&take=100`).expect(200)
    const videoId = episodes.body[0][0].videos[0].videoId

    const res = await api('get', `/api/v1/cinema/episode/stream/${videoId}`)
      .set('Range', 'bytes=0-99')
      .expect(206)

    expect(res.headers['content-type']).toMatch(/^video\//)
    expect(Number(res.headers['content-length'])).toBe(100)
  })

  it('refuses to serve a movie through the episode endpoint', async () => {
    const movie = await findMovie('Sample Movie')
    const detail = await api('get', `/api/v1/cinema/movie/${movie.movieId}`).expect(200)

    await api('get', `/api/v1/cinema/episode/stream/${detail.body.versions[0].parts[0].videoId}`).expect(404)
  })
})

// -------------------------------------------------------------------------
// Ratings
// -------------------------------------------------------------------------

describe('ratings for the cinema media types', () => {
  it('rates a movie and returns it hydrated', async () => {
    const movie = await findMovie('Collide')

    await api('put', '/api/v1/ratings')
      .send({ mediaType: 'movie', mediaId: movie.movieId, rating: 1 })
      .expect(200)

    const res = await api('get', '/api/v1/ratings?type=movie&favorites=true&take=100').expect(200)
    const rated = res.body[0].find((rating) => rating.mediaId === movie.movieId)

    expect(rated).toBeDefined()
    expect(rated.media.title).toBe('Collide')
  })

  it('rates a show and returns it hydrated', async () => {
    const show = await findShow('Sample Show')

    await api('put', '/api/v1/ratings')
      .send({ mediaType: 'tv_show', mediaId: show.tvShowId, rating: 1 })
      .expect(200)

    const res = await api('get', '/api/v1/ratings?type=tv_show&take=100').expect(200)
    const rated = res.body[0].find((rating) => rating.mediaId === show.tvShowId)

    expect(rated.media.title).toBe('Sample Show')
  })

  it('rates an episode and returns it hydrated with its show', async () => {
    const show = await findShow('Sample Show')
    const episodes = await api('get', `/api/v1/cinema/show/${show.tvShowId}/episodes?season=1&take=1`).expect(200)
    const episodeId = episodes.body[0][0].tvEpisodeId

    await api('put', '/api/v1/ratings')
      .send({ mediaType: 'tv_episode', mediaId: episodeId, rating: 1 })
      .expect(200)

    const res = await api('get', '/api/v1/ratings?type=tv_episode&take=100').expect(200)
    const rated = res.body[0].find((rating) => rating.mediaId === episodeId)

    expect(rated.media.season.show.tvShowId).toBe(show.tvShowId)
  })

  it('surfaces a favourited movie on the movies list', async () => {
    const res = await api('get', '/api/v1/cinema/movies?take=100&favorites=true').expect(200)

    expect(res.body[0]).toHaveLength(1)
    expect(res.body[0][0].title).toBe('Collide')
    expect(res.body[0][0].rating).toBe(1)
  })

  it('refuses a media type that is not in the enum', async () => {
    await api('put', '/api/v1/ratings')
      .send({ mediaType: 'tv_channel', mediaId: 'x', rating: 1 })
      .expect(400)
  })
})
