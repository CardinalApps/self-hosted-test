import * as fs from 'fs'
import * as os from 'os'
import * as path from 'path'
import * as request from 'supertest'
import { getRepositoryToken } from '@nestjs/typeorm'
import { Repository } from 'typeorm'
import { v4 as uuid } from 'uuid'

import { createTestApp, destroyTestApp, waitForBackgroundJobs, TestApp } from '../../helpers/create-app'
import { UserService } from '../../../src/modules/user/user.service'
import { IndexingStates, RunType } from '../../../src/modules/indexing/enums'

import { Job } from '../../../src/modules/job/job.entity'
import { JobTask } from '../../../src/modules/job/job-task.entity'
import { JobStatus, JobTaskStatus, JobTaskType, JobType } from '../../../src/modules/job/enums'
import { VideoProbeJobService } from '../../../src/modules/job/jobs/video-probe.service'

import { Video } from '../../../src/modules/video/video.entity'
import { VideoStream } from '../../../src/modules/video/video-stream.entity'
import { VideoChapter } from '../../../src/modules/video/video-chapter.entity'
import { VideoMetadata } from '../../../src/modules/video/video-metadata.entity'
import { FFPROBE_PROBE_VERSION, FfprobeProbeProvider } from '../../../src/modules/video/providers/ffprobe-probe.provider'
import { HeaderProbeProvider } from '../../../src/modules/video/providers/header-probe.provider'
import * as ffmpegBinaries from '../../../src/utils/ffmpeg'

/*
  Runs the real ffprobe that `scripts/ffmpeg.mjs fetch` downloads (test:integration fetches it
  first). The library is indexed with ffprobe switched off, the way a server built before
  ffprobe was installed indexed it, and the job then upgrades those rows.
*/

const VIDEO_FIXTURES = path.resolve(__dirname, '../../fixtures/video')

const libraryDir = path.join(os.tmpdir(), `cardinal-video-probe-${process.pid}-${Date.now()}`)
const moviesDir = path.join(libraryDir, 'movies')
const tvDir = path.join(libraryDir, 'tv')

const HDR_MOVIE = 'HDR Movie (2020)/HDR Movie (2020).mp4'
const TRACKS_MOVIE = 'Tracks Movie (2021)/Tracks Movie (2021).mkv'

let testApp: TestApp
let authToken: string

let jobRepository: Repository<Job>
let jobTaskRepository: Repository<JobTask>
let videoRepository: Repository<Video>
let streamRepository: Repository<VideoStream>
let chapterRepository: Repository<VideoChapter>
let metadataRepository: Repository<VideoMetadata>

let ffprobeSwitch: jest.SpyInstance

function place(fixture: string, relativePath: string): void {
  const target = path.join(moviesDir, relativePath)
  fs.mkdirSync(path.dirname(target), { recursive: true })
  fs.copyFileSync(path.join(VIDEO_FIXTURES, fixture), target)
}

async function waitForIdleState(timeoutMs = 60000): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 250))

  const startTime = Date.now()
  while (Date.now() - startTime < timeoutMs) {
    const res = await request(testApp.app.getHttpServer())
      .get('/api/v1/index/state')
      .set('Authorization', `Bearer ${authToken}`)
    if (res.body?.state === IndexingStates.IDLE) {
      return
    }
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
  throw new Error(`Indexing service did not become idle within ${timeoutMs}ms`)
}

async function runIndexer(): Promise<void> {
  await request(testApp.app.getHttpServer())
    .post('/api/v1/index/run')
    .set('Authorization', `Bearer ${authToken}`)
    .send({ type: RunType.FULL, indexMusic: false, indexPhotos: false, indexMovies: true, indexTV: false })

  await waitForIdleState()
  await waitForBackgroundJobs(testApp)
}

/**
 * Runs a whole probe job the way the task queue does, with a worker of its own.
 */
async function runProbeJob(): Promise<JobTask[]> {
  const worker = await testApp.moduleRef.resolve(VideoProbeJobService)
  const job = await jobRepository.save({
    jobId: uuid(),
    type: JobType.VIDEO_PROBE,
    status: JobStatus.RUNNING,
  } as Partial<Job>)

  const tasks: JobTask[] = []
  const failed: number[] = []

  for (let page = 0; page < 100; page++) {
    const targets = await worker.getWork(failed, 25)

    if (!targets.length) {
      break
    }

    for (const target of targets) {
      const task = await jobTaskRepository.save({
        jobTaskId: uuid(),
        target: String(target),
        status: JobTaskStatus.DRAFT,
        job,
      } as Partial<JobTask>)

      const done = await worker.executeTask(task)

      if (done.status === JobTaskStatus.ERRORED) {
        failed.push(target)
      }

      tasks.push(done)
    }
  }

  await jobRepository.update({ id: job.id }, { status: JobStatus.COMPLETED })

  return tasks
}

async function videoAt(relativePath: string): Promise<Video> {
  return await videoRepository
    .createQueryBuilder('video')
    .innerJoinAndSelect('video.file', 'file')
    .where('file.absolutePath = :absolutePath', { absolutePath: path.join(moviesDir, relativePath) })
    .getOne()
}

async function embeddedRows(video: Video): Promise<string[]> {
  const rows = await metadataRepository.find({ where: { video: { id: video.id }, metadataFormat: 'embedded' } })
  return rows.map((row) => `${row.metaKey}=${row.metaValue}`).sort()
}

beforeAll(async () => {
  place('hdr10.mp4', HDR_MOVIE)
  place('multi-track.mkv', TRACKS_MOVIE)
  fs.mkdirSync(tvDir, { recursive: true })

  /* eslint-disable turbo/no-undeclared-env-vars -- the indexer reads the library roots from the environment */
  process.env.MOVIES_DIR = moviesDir
  process.env.TV_DIR = tvDir
  /* eslint-enable turbo/no-undeclared-env-vars */

  testApp = await createTestApp()

  jobRepository = testApp.moduleRef.get(getRepositoryToken(Job))
  jobTaskRepository = testApp.moduleRef.get(getRepositoryToken(JobTask))
  videoRepository = testApp.moduleRef.get(getRepositoryToken(Video))
  streamRepository = testApp.moduleRef.get(getRepositoryToken(VideoStream))
  chapterRepository = testApp.moduleRef.get(getRepositoryToken(VideoChapter))
  metadataRepository = testApp.moduleRef.get(getRepositoryToken(VideoMetadata))

  await request(testApp.app.getHttpServer())
    .post('/api/v1/setup')
    .send({ serverName: 'Video Probe Test Server', theme: 'dark', sendAnonymousUsageData: false })

  const guestAccount = await testApp.moduleRef.get(UserService).getGuestAccount()
  const loginRes = await request(testApp.app.getHttpServer())
    .post('/api/v1/auth/login')
    .set('cardinal-app', 'admin')
    .send({ userId: guestAccount.userId })
    .expect(201)

  authToken = loginRes.body.JWT

  // Index the way a server without ffprobe does
  ffprobeSwitch = jest.spyOn(ffmpegBinaries, 'isFfmpegBinaryAvailable').mockResolvedValue(false)

  await runIndexer()
}, 300000)

afterAll(async () => {
  ffprobeSwitch?.mockRestore()

  if (testApp) {
    await waitForBackgroundJobs(testApp)
    await destroyTestApp(testApp)
  }

  fs.rmSync(libraryDir, { recursive: true, force: true })
})

describe('the real ffprobe', () => {
  it('runs on this machine', async () => {
    ffprobeSwitch.mockRestore()

    expect(await new FfprobeProbeProvider().isAvailable()).toBe(true)

    ffprobeSwitch = jest.spyOn(ffmpegBinaries, 'isFfmpegBinaryAvailable').mockResolvedValue(false)
  })

  it.each([
    ['tagged.mkv'],
    ['multi-track.mkv'],
    ['hdr10.mp4'],
    ['hlg.mkv'],
    ['chapters.mp4'],
    ['rotated.mov'],
  ])('keeps the header readers\' container, tags and artwork for %s', async (fixture) => {
    const file = path.join(VIDEO_FIXTURES, fixture)
    const header = await new HeaderProbeProvider().probe(file)
    const ffprobe = await new FfprobeProbeProvider().probe(file)

    expect(ffprobe.provider).toBe('ffprobe')
    expect(ffprobe.container).toBe(header.container)
    expect(ffprobe.tags).toEqual(header.tags)
    expect(ffprobe.embeddedArtwork.length).toBe(header.embeddedArtwork.length)
    expect(ffprobe.streams.map((stream) => stream.kind)).toEqual(header.streams.map((stream) => stream.kind))
  })

  it('reads the HDR format, bit depth and exact codec strings', async () => {
    const hdr10 = await new FfprobeProbeProvider().probe(path.join(VIDEO_FIXTURES, 'hdr10.mp4'))
    const hlg = await new FfprobeProbeProvider().probe(path.join(VIDEO_FIXTURES, 'hlg.mkv'))

    expect([hdr10.hdrFormat, hdr10.bitDepth, hdr10.streams[0].codecString]).toEqual(['HDR10', 10, 'hvc1.2.4.L30.90'])
    expect([hlg.hdrFormat, hlg.bitDepth, hlg.streams[0].codecString]).toEqual(['HLG', 10, 'hvc1.2.4.L30.90'])
  })
})

describe('indexing without ffprobe', () => {
  it('writes header-probed rows', async () => {
    const hdr = await videoAt(HDR_MOVIE)
    const tracks = await videoAt(TRACKS_MOVIE)

    expect(hdr.probeProvider).toBe('header')
    expect(hdr.hdrFormat).toBeNull()
    expect(hdr.bitDepth).toBeNull()
    expect(hdr.frameRate).toBeNull()
    expect(tracks.probeProvider).toBe('header')
  })

  it('does not start a probe job', async () => {
    expect(await jobRepository.count({ where: { type: JobType.VIDEO_PROBE } })).toBe(0)
  })

  it('gives a probe job started by hand nothing to do', async () => {
    const worker = await testApp.moduleRef.resolve(VideoProbeJobService)

    expect(await worker.countWork([])).toBe(0)
    expect(await worker.getWork([], 10)).toEqual([])
  })
})

describe('the video_probe job', () => {
  let embeddedBefore: string[]
  let tasks: JobTask[]

  beforeAll(async () => {
    embeddedBefore = await embeddedRows(await videoAt(TRACKS_MOVIE))

    ffprobeSwitch.mockRestore()

    tasks = await runProbeJob()
  })

  it('probes every header-probed video once, and stamps its task type', async () => {
    expect(tasks).toHaveLength(2)
    expect(tasks.every((task) => task.status === JobTaskStatus.COMPLETED)).toBe(true)
    expect(tasks.every((task) => task.type === JobTaskType.PROBE_VIDEO)).toBe(true)
  })

  it('upgrades the row to ffprobe with the technical facts the header readers lack', async () => {
    const hdr = await videoAt(HDR_MOVIE)

    expect(hdr.probeProvider).toBe('ffprobe')
    expect(hdr.probeVersion).toBe(FFPROBE_PROBE_VERSION)
    expect(hdr.hdrFormat).toBe('HDR10')
    expect(hdr.bitDepth).toBe(10)
    expect(hdr.frameRate).toBe(10)
    expect(hdr.videoCodec).toBe('hevc')
    expect(hdr.videoCodecString).toBe('hvc1.2.4.L30.90')
    expect(hdr.container).toBe('mp4')
  })

  it('replaces the streams and chapters', async () => {
    const tracks = await videoAt(TRACKS_MOVIE)
    const streams = await streamRepository.find({ where: { video: { id: tracks.id } }, order: { streamIndex: 'ASC' } })
    const chapters = await chapterRepository.find({ where: { video: { id: tracks.id } }, order: { chapterIndex: 'ASC' } })

    expect(streams.map((stream) => [stream.kind, stream.codecString ?? null])).toEqual([
      ['video', 'avc1.64000a'],
      ['audio', 'mp4a.40.2'],
      ['audio', 'ac-3'],
      ['subtitle', null],
      ['subtitle', null],
    ])
    expect(streams[4].isHearingImpaired).toBe(true)
    expect(chapters.map((chapter) => [chapter.startMs, chapter.endMs, chapter.title])).toEqual([
      [0, 400, 'Opening'],
      [400, 1000, 'Finale'],
    ])
  })

  it('leaves the embedded metadata rows alone', async () => {
    expect(await embeddedRows(await videoAt(TRACKS_MOVIE))).toEqual(embeddedBefore)
  })

  it('has nothing left to do', async () => {
    const worker = await testApp.moduleRef.resolve(VideoProbeJobService)

    expect(await worker.countWork([])).toBe(0)
  })

  it('finds rows an older ffprobe version wrote', async () => {
    const tracks = await videoAt(TRACKS_MOVIE)
    const worker = await testApp.moduleRef.resolve(VideoProbeJobService)

    await videoRepository.update({ id: tracks.id }, { probeVersion: FFPROBE_PROBE_VERSION - 1 })

    expect(await worker.getWork([], 10)).toEqual([tracks.id])
  })
})

describe('the video_probe job starts itself after indexing', () => {
  it('runs once ffprobe is present and a video still needs it', async () => {
    const tracks = await videoAt(TRACKS_MOVIE)

    await videoRepository.update({ id: tracks.id }, { probeProvider: 'header' })

    await runIndexer()

    const jobs = await jobRepository.find({ where: { type: JobType.VIDEO_PROBE } })
    const upgraded = await videoAt(TRACKS_MOVIE)

    expect(jobs.length).toBeGreaterThan(0)
    expect(upgraded.probeProvider).toBe('ffprobe')
    expect(upgraded.probeVersion).toBe(FFPROBE_PROBE_VERSION)
  })
})
