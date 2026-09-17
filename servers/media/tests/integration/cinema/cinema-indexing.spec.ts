import * as path from 'path'
import * as request from 'supertest'
import { getRepositoryToken } from '@nestjs/typeorm'
import { Repository } from 'typeorm'

import { createTestApp, destroyTestApp, waitForBackgroundJobs, TestApp } from '../../helpers/create-app'
import { UserService } from '../../../src/modules/user/user.service'
import { IndexingStates, RunLogEvent, RunType } from '../../../src/modules/indexing/enums'
import { RunLog } from '../../../src/modules/indexing/entities/run-log.entity'
import { Movie } from '../../../src/modules/movie/movie.entity'
import { TvShow } from '../../../src/modules/tv/tv-show.entity'
import { TvSeason } from '../../../src/modules/tv/tv-season.entity'
import { TvEpisode } from '../../../src/modules/tv/tv-episode.entity'
import { CinemaVideo } from '../../../src/modules/cinema/cinema-video.entity'
import { CinemaVideoRole, CinemaExtraType, CinemaNameReason } from '../../../src/modules/cinema/enums'

const MOVIES_FIXTURES_DIR = path.resolve(__dirname, '../../fixtures/movies')
const TV_FIXTURES_DIR = path.resolve(__dirname, '../../fixtures/tv')

let testApp: TestApp
let authToken: string

let movieRepository: Repository<Movie>
let showRepository: Repository<TvShow>
let seasonRepository: Repository<TvSeason>
let episodeRepository: Repository<TvEpisode>
let cinemaVideoRepository: Repository<CinemaVideo>
let runLogRepository: Repository<RunLog>

/**
 * Polls the indexing state endpoint until the service is idle.
 */
async function waitForIdleState(server, token: string, timeoutMs = 60000): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 250))

  const startTime = Date.now()
  while (Date.now() - startTime < timeoutMs) {
    const res = await request(server).get('/api/v1/index/state').set('Authorization', `Bearer ${token}`)
    if (res.body?.state === IndexingStates.IDLE) {
      return
    }
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
  throw new Error(`Indexing service did not become idle within ${timeoutMs}ms`)
}

const movieByTitle = (title: string) => movieRepository.findOne({
  where: { title },
  relations: { videos: { video: { file: true } } },
})

beforeAll(async () => {
  /* eslint-disable turbo/no-undeclared-env-vars -- the indexer reads the library roots from the environment */
  process.env.MOVIES_DIR = MOVIES_FIXTURES_DIR
  process.env.TV_DIR = TV_FIXTURES_DIR
  /* eslint-enable turbo/no-undeclared-env-vars */

  testApp = await createTestApp()

  movieRepository = testApp.moduleRef.get(getRepositoryToken(Movie))
  showRepository = testApp.moduleRef.get(getRepositoryToken(TvShow))
  seasonRepository = testApp.moduleRef.get(getRepositoryToken(TvSeason))
  episodeRepository = testApp.moduleRef.get(getRepositoryToken(TvEpisode))
  cinemaVideoRepository = testApp.moduleRef.get(getRepositoryToken(CinemaVideo))
  runLogRepository = testApp.moduleRef.get(getRepositoryToken(RunLog))

  await request(testApp.app.getHttpServer())
    .post('/api/v1/setup')
    .send({ serverName: 'Cinema Test Server', theme: 'dark', sendAnonymousUsageData: false })

  const userService = testApp.moduleRef.get(UserService)
  const guestAccount = await userService.getGuestAccount()

  const loginRes = await request(testApp.app.getHttpServer())
    .post('/api/v1/auth/login')
    .set('cardinal-app', 'admin')
    .send({ userId: guestAccount.userId })
    .expect(201)

  authToken = loginRes.body.JWT

  await request(testApp.app.getHttpServer())
    .post('/api/v1/index/run')
    .set('Authorization', `Bearer ${authToken}`)
    .send({ type: RunType.FULL, indexMusic: false, indexPhotos: false, indexMovies: true, indexTV: true })

  await waitForIdleState(testApp.app.getHttpServer(), authToken)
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
// File level
// -------------------------------------------------------------------------

describe('the scan walks both cinema libraries', () => {
  it('indexes every movie and TV file on disk', async () => {
    const res = await request(testApp.app.getHttpServer())
      .get('/api/v1/index/counts')
      .set('Authorization', `Bearer ${authToken}`)
      .expect(200)

    expect(res.body.movieFiles).toBe(18)
    expect(res.body.tvFiles).toBe(13)
  })

  it('gives every indexed file its own video row', async () => {
    const links = await cinemaVideoRepository.find({ relations: { video: true } })
    expect(links).toHaveLength(31)
    expect(links.every((link) => !!link.video)).toBe(true)
  })

  it('keeps the same relative path under both libraries apart', async () => {
    const movie = await movieByTitle('Collide')
    const show = await showRepository.findOne({ where: { title: 'Collide' } })

    expect(movie).toBeTruthy()
    expect(show).toBeTruthy()
    expect(movie.videos).toHaveLength(1)
  })
})

// -------------------------------------------------------------------------
// Movies
// -------------------------------------------------------------------------

describe('movie indexing', () => {
  it('creates one movie per identity and nothing for the unsorted file', async () => {
    const [movies, total] = await movieRepository.findAndCount()
    expect(total).toBe(12)
    expect(movies.map((movie) => movie.title)).toContain('Sample Movie')
  })

  it('takes identity from the movie folder', async () => {
    const movie = await movieByTitle('Sample Movie')
    expect(movie.year).toBe(2020)
    expect(movie.identityKey).toBe('sample movie|2020')
  })

  it('keeps a number at the start of a title', async () => {
    const movie = await movieByTitle('2001 - A Space Odyssey')
    expect(movie.year).toBe(1968)
  })

  it('reads a year in square brackets', async () => {
    const movie = await movieByTitle('Bracket Year')
    expect(movie.year).toBe(2018)
  })

  it('reads brace identifier tags', async () => {
    const movie = await movieByTitle('Tagged Movie')
    expect(movie.imdbId).toBe('tt1234567')
  })

  it('indexes a loose file at the library root with no movie folder', async () => {
    const movie = await movieByTitle('Loose Movie')
    expect(movie.year).toBe(2018)
    expect(movie.videos[0].itemFolder).toBeNull()
  })

  it('indexes a movie with no year and says the name was suspect', async () => {
    const movie = await movieByTitle('No Year Movie')
    expect(movie.year).toBeNull()

    const suspect = await runLogRepository.find({ where: { event: RunLogEvent.CINEMA_NAME_SUSPECT } })
    expect(suspect.some((row) => row.filePath.includes('No Year Movie'))).toBe(true)
    expect(suspect.every((row) => row.details.reason === CinemaNameReason.NO_YEAR)).toBe(true)
  })

  it('makes an edition another version of the same movie', async () => {
    const movie = await movieByTitle('Another Movie')
    expect(movie.videos).toHaveLength(2)

    const editions = movie.videos.map((video) => video.edition)
    expect(editions).toContain("Director's Cut")
    expect(editions).toContain(null)
  })

  it('makes two parts of one movie two link rows in order', async () => {
    const movie = await movieByTitle('Two Parter')
    const parts = movie.videos.map((video) => video.partNumber).sort()
    expect(parts).toEqual([1, 2])
  })

  it('merges the same movie found under two grouping folders into two versions', async () => {
    const movie = await movieByTitle('Grouped Movie')
    expect(movie.videos).toHaveLength(2)

    const labels = movie.videos.map((video) => video.versionLabel).sort()
    expect(labels).toEqual(['1080p', '2160p'])
  })

  it('treats a folder holding a different movie as a grouping folder', async () => {
    const frozen = await movieByTitle('Frozen')
    const sequel = await movieByTitle('Frozen II')

    expect(frozen.year).toBe(2013)
    expect(sequel.year).toBe(2019)
    expect(sequel.videos[0].itemFolder).toBeNull()
  })

  it('attaches extras to the movie beside them', async () => {
    const movie = await movieByTitle('Sample Movie')
    const extras = movie.videos.filter((video) => video.role === CinemaVideoRole.EXTRA)

    expect(extras).toHaveLength(2)
    expect(extras.map((extra) => extra.extraType).sort()).toEqual([
      CinemaExtraType.DELETED_SCENE,
      CinemaExtraType.TRAILER,
    ])
    expect(extras.find((extra) => extra.extraType === CinemaExtraType.TRAILER).extraTitle).toBe('Teaser')
  })

  it('does not invent a movie for an extras folder with no feature', async () => {
    const movie = await movieRepository.findOne({ where: { title: 'Marvel' } })
    expect(movie).toBeNull()

    const unsorted = await cinemaVideoRepository.find({
      where: { role: CinemaVideoRole.UNSORTED },
      relations: { video: { file: true } },
    })

    expect(unsorted.some((link) => link.video.file.relativePath.includes('Marvel'))).toBe(true)
  })

  it('denormalizes the primary version runtime and label', async () => {
    const movie = await movieByTitle('Grouped Movie')
    expect(movie.runtimeSeconds).toBeCloseTo(1, 1)
    expect(movie.primaryVersionLabel).toBe('1080p')
  })

  it('falls back to the probe for a version label when the name has none', async () => {
    const movie = await movieByTitle('Sample Movie')
    const feature = movie.videos.find((video) => video.role === CinemaVideoRole.FEATURE)
    expect(feature.versionLabel).toBe('96p')
  })
})

// -------------------------------------------------------------------------
// TV
// -------------------------------------------------------------------------

describe('TV indexing', () => {
  const showByTitle = (title: string) => showRepository.findOne({
    where: { title },
    relations: { seasons: { episodes: true } },
  })

  it('creates one show per show folder', async () => {
    const [, total] = await showRepository.findAndCount()
    expect(total).toBe(6)
  })

  it('reads the show folder name and year', async () => {
    const show = await showByTitle('Tagged Show')
    expect(show.year).toBe(2005)
    expect(show.tvdbId).toBe('73244')
  })

  it('makes the folder above a season folder the show', async () => {
    const show = await showByTitle('Anime')
    expect(show.seasons).toHaveLength(1)
    expect(show.seasons[0].number).toBe(1)
  })

  it('indexes episodes that live directly in the show folder', async () => {
    const show = await showByTitle('Flat Show')
    expect(show.seasons[0].number).toBe(2)
    expect(show.seasons[0].episodes[0].number).toBe(3)
  })

  it('reads Specials as season zero', async () => {
    const show = await showByTitle('Sample Show')
    const specials = show.seasons.find((season) => season.number === 0)
    expect(specials).toBeTruthy()
    expect(specials.episodes).toHaveLength(1)
  })

  it('lets the file win over a disagreeing season folder, and says so', async () => {
    const show = await showByTitle('Sample Show')
    const seasonOne = show.seasons.find((season) => season.number === 1)
    expect(seasonOne.episodes.map((episode) => episode.number).sort((a, b) => a - b)).toEqual([1, 2, 3, 5])

    const mismatches = await runLogRepository.find({ where: { event: RunLogEvent.CINEMA_NAME_MISMATCH } })
    expect(mismatches.some((row) => row.details.reason === CinemaNameReason.SEASON_FOLDER_MISMATCH)).toBe(true)
  })

  it('makes a multi-episode file one episode spanning its numbers', async () => {
    const show = await showByTitle('Sample Show')
    const seasonOne = show.seasons.find((season) => season.number === 1)
    const span = seasonOne.episodes.find((episode) => episode.number === 3)

    expect(span.endNumber).toBe(4)
    expect(span.title).toBe('Two Parter')
  })

  it('takes the episode title from the file name', async () => {
    const episode = await episodeRepository.findOne({ where: { title: 'Second' } })
    expect(episode.number).toBe(2)
  })

  it('attaches season extras to their season and show extras to the show', async () => {
    const extras = await cinemaVideoRepository.find({
      where: { role: CinemaVideoRole.EXTRA },
      relations: { season: true, show: true, movie: true },
    })

    const seasonExtra = extras.find((extra) => extra.extraType === CinemaExtraType.FEATURETTE)
    const showExtra = extras.find((extra) => extra.extraType === CinemaExtraType.BEHIND_THE_SCENES)

    expect(seasonExtra.season).toBeTruthy()
    expect(showExtra.show).toBeTruthy()
    expect(showExtra.season).toBeNull()
  })

  it('makes a file with no episode marker unsorted but keeps it with its show', async () => {
    const unsorted = await cinemaVideoRepository.find({
      where: { role: CinemaVideoRole.UNSORTED },
      relations: { show: true, video: { file: true } },
    })

    const noMarker = unsorted.find((link) => link.video.file.relativePath.includes('Unsorted Show'))
    expect(noMarker.show.title).toBe('Unsorted Show')

    const rows = await runLogRepository.find({ where: { event: RunLogEvent.FILE_UNSORTED } })
    expect(rows.some((row) => row.details.reason === CinemaNameReason.NO_EPISODE_MARKER)).toBe(true)
  })

  it('makes a file at the library root unsorted with no show', async () => {
    const unsorted = await cinemaVideoRepository.find({
      where: { role: CinemaVideoRole.UNSORTED },
      relations: { show: true, video: { file: true } },
    })

    const loose = unsorted.find((link) => link.video.file.relativePath === '/loose-at-root.mkv')
    expect(loose.show).toBeNull()

    const rows = await runLogRepository.find({ where: { event: RunLogEvent.FILE_UNSORTED } })
    expect(rows.some((row) => row.details.reason === CinemaNameReason.NO_SHOW_FOLDER)).toBe(true)
  })

  it('denormalizes episode counts and runtime on the season and the show', async () => {
    const show = await showRepository.findOne({ where: { title: 'Sample Show' } })
    const seasons = await seasonRepository.find({ where: { show: { id: show.id } } })
    const seasonOne = seasons.find((season) => season.number === 1)

    expect(seasonOne.episodeCount).toBe(4)
    expect(show.episodeCount).toBe(5)
    expect(show.seasonCount).toBe(2)
    expect(show.totalRuntimeSeconds).toBeCloseTo(5, 0)
    expect(show.newestEpisodeAt).toBeTruthy()
  })

  it('records the folders the artwork job will look in', async () => {
    const links = await cinemaVideoRepository.find({
      where: { role: CinemaVideoRole.FEATURE },
      relations: { episode: true, video: { file: true } },
    })

    const pilot = links.find((link) => link.video.file.relativePath.includes('Sample Show - S01E01'))
    expect(pilot.showFolder).toBe('/Sample Show')
    expect(pilot.seasonFolder).toBe('/Sample Show/Season 01')
    expect(pilot.itemFolder).toBe('/Sample Show/Season 01')
  })
})

// -------------------------------------------------------------------------
// Run log
// -------------------------------------------------------------------------

describe('the run log explains every file it could not place', () => {
  it('writes one unsorted row per unsorted file', async () => {
    const rows = await runLogRepository.find({ where: { event: RunLogEvent.FILE_UNSORTED } })
    const links = await cinemaVideoRepository.count({ where: { role: CinemaVideoRole.UNSORTED } })

    expect(links).toBe(4)
    expect(rows).toHaveLength(4)
  })

  it('never leaves a reason empty', async () => {
    const rows = await runLogRepository.find({ where: { event: RunLogEvent.FILE_UNSORTED } })
    expect(rows.every((row) => typeof row.details?.reason === 'string' && row.details.reason.length)).toBe(true)
  })
})
