import { getRepositoryToken } from '@nestjs/typeorm'
import { Repository } from 'typeorm'
import { v4 as uuid } from 'uuid'

import { createTestApp, destroyTestApp, TestApp } from '../../helpers/create-app'

import { AlbumArtThumbnailsJobService } from '../../../src/modules/job/jobs/album-art-thumbnails.service'
import { Job } from '../../../src/modules/job/job.entity'
import { JobTask } from '../../../src/modules/job/job-task.entity'
import { JobStatus, JobTaskStatus, JobType } from '../../../src/modules/job/enums'

import { File } from '../../../src/modules/indexing/entities/file.entity'
import { MusicTrack } from '../../../src/modules/music-track/music-track.entity'
import { MusicRelease } from '../../../src/modules/music-release/music-release.entity'
import { MusicReleaseThumbnail } from '../../../src/modules/music-release/music-release-thumbnail.entity'
import { MusicReleaseService } from '../../../src/modules/music-release/music-release.service'
import { ThumbnailService } from '../../../src/modules/thumbnail/thumbnail.service'
import { CreatedThumbnails, CreateThumbnailsOptions } from '../../../src/modules/thumbnail/types'

import * as fileUtils from '../../../src/utils/file'

/*
 * Thumbnails are really made by sharp in a worker thread whose entry point only exists as
 * compiled JS, so the thumbnail service is stubbed here. What these specs are about is which
 * sizes the job decides to create and what it writes when there is no artwork to create them
 * from, none of which involves sharp.
 */
jest.mock('../../../src/utils/file', () => ({
  ...jest.requireActual('../../../src/utils/file'),
  readEmbeddedMusicMetadata: jest.fn(),
}))

const readEmbeddedMusicMetadata = fileUtils.readEmbeddedMusicMetadata as jest.Mock

let testApp: TestApp
let jobRepository: Repository<Job>
let jobTaskRepository: Repository<JobTask>
let releaseRepository: Repository<MusicRelease>
let thumbnailRepository: Repository<MusicReleaseThumbnail>
let fileRepository: Repository<File>
let trackRepository: Repository<MusicTrack>

let thumbnailService: ThumbnailService
let musicReleaseService: MusicReleaseService
let job: Job

// Stand-in for what sharp would have written to the thumbnail cache
const createdThumbnailsFor = (options: CreateThumbnailsOptions): CreatedThumbnails => ({
  status: 'success',
  executionDuration: 1,
  files: Object.fromEntries(Object.keys(options.sizes).map((size) => [size, {
    absoluteFilePath: `/tmp/cardinal-test-${size}-${uuid()}.jpeg`,
    relativeSrc: `${size}-${uuid()}.jpeg`,
    format: 'jpeg',
    width: 160,
    height: 160,
    size: 1024,
  }])),
} as unknown as CreatedThumbnails)

/**
 * Seed a release with one indexed track, and optionally some thumbnails it already has.
 */
async function seedRelease(title: string, existingSizes: string[] = []): Promise<MusicRelease> {
  const release = await releaseRepository.save({
    title,
    musicReleaseId: uuid(),
  } as Partial<MusicRelease>)

  const file = await fileRepository.save({
    fileId: uuid(),
    absolutePath: `/music/${uuid()}/track.mp3`,
    relativePath: `${uuid()}/track.mp3`,
    extension: 'mp3',
    app: 'music',
    mediaType: 'music',
    size: 1000,
    lastSeen: new Date(),
  } as Partial<File>)

  await trackRepository.save({
    musicTrackId: uuid(),
    title: 'Track',
    file,
    release,
  } as Partial<MusicTrack>)

  for (const size of existingSizes) {
    await thumbnailRepository.save({
      thumbnailId: uuid(),
      absolutePath: `/tmp/${size}.jpeg`,
      relativeSrc: `${size}.jpeg`,
      size,
      format: 'jpeg',
      width: 160,
      height: 160,
      bytes: 1024,
      release,
    } as Partial<MusicReleaseThumbnail>)
  }

  return release
}

/**
 * Run one album artwork task against a release and return the task as the worker left it.
 */
async function runTask(worker: AlbumArtThumbnailsJobService, release: MusicRelease): Promise<JobTask> {
  const task = await jobTaskRepository.save({
    jobTaskId: uuid(),
    target: String(release.id),
    status: JobTaskStatus.DRAFT,
    job,
  } as Partial<JobTask>)

  return await worker.executeTask(task)
}

const sizesOf = async (release: MusicRelease): Promise<string[]> => {
  const thumbnails = await thumbnailRepository.find({ where: { release: { id: release.id } } })
  return thumbnails.map(({ size }) => size).sort()
}

beforeAll(async () => {
  testApp = await createTestApp()

  jobRepository = testApp.moduleRef.get(getRepositoryToken(Job))
  jobTaskRepository = testApp.moduleRef.get(getRepositoryToken(JobTask))
  releaseRepository = testApp.moduleRef.get(getRepositoryToken(MusicRelease))
  thumbnailRepository = testApp.moduleRef.get(getRepositoryToken(MusicReleaseThumbnail))
  fileRepository = testApp.moduleRef.get(getRepositoryToken(File))
  trackRepository = testApp.moduleRef.get(getRepositoryToken(MusicTrack))

  thumbnailService = testApp.moduleRef.get(ThumbnailService)
  musicReleaseService = testApp.moduleRef.get(MusicReleaseService)

  job = await jobRepository.save({
    jobId: uuid(),
    type: JobType.ALBUM_ART_THUMBNAILS,
    status: JobStatus.RUNNING,
  } as Partial<Job>)
}, 90000)

afterAll(async () => {
  await destroyTestApp(testApp)
})

beforeEach(() => {
  jest.restoreAllMocks()
  readEmbeddedMusicMetadata.mockReset()
  jest.spyOn(thumbnailService, 'createThumbnails')
    .mockImplementation(async (options) => createdThumbnailsFor(options))
})

/**
 * Artwork the job finds on disk next to the release.
 */
const withArtworkOnDisk = () => {
  jest.spyOn(musicReleaseService, 'getFileSystemArtwork').mockResolvedValue(['/music/album/cover.jpg'])
}

/**
 * A release with nothing to make a cover from: nothing on disk, nothing embedded.
 */
const withNoArtwork = () => {
  jest.spyOn(musicReleaseService, 'getFileSystemArtwork').mockResolvedValue([])
  readEmbeddedMusicMetadata.mockResolvedValue({ common: {} })
}

describe('the album artwork thumbnails job', () => {
  it('creates every configured size for a release that has none', async () => {
    const worker = await testApp.moduleRef.resolve(AlbumArtThumbnailsJobService)
    withArtworkOnDisk()

    const release = await seedRelease('A Release With Art')
    const task = await runTask(worker, release)

    expect(task.status).toBe(JobTaskStatus.COMPLETED)
    expect(await sizesOf(release)).toEqual(['medium_nocrop', 'small_nocrop'])
  })

  /*
   * The repair this job exists for: a release that was indexed with one size configured, or
   * whose second size was lost, must get the missing one back without the first being redone.
   */
  it('backfills only the size a release is missing', async () => {
    const worker = await testApp.moduleRef.resolve(AlbumArtThumbnailsJobService)
    withArtworkOnDisk()

    const release = await seedRelease('A Half Done Release', ['small_nocrop'])
    const task = await runTask(worker, release)

    expect(task.status).toBe(JobTaskStatus.COMPLETED)
    expect(await sizesOf(release)).toEqual(['medium_nocrop', 'small_nocrop'])

    const requested = (thumbnailService.createThumbnails as jest.Mock).mock.calls[0][0]
    expect(Object.keys(requested.sizes)).toEqual(['medium_nocrop'])
  })

  it('does nothing and stays completed when every size is already there', async () => {
    const worker = await testApp.moduleRef.resolve(AlbumArtThumbnailsJobService)
    withArtworkOnDisk()

    const release = await seedRelease('A Complete Release', ['small_nocrop', 'medium_nocrop'])
    const task = await runTask(worker, release)

    expect(task.status).toBe(JobTaskStatus.COMPLETED)
    expect(thumbnailService.createThumbnails).not.toHaveBeenCalled()
    expect(await sizesOf(release)).toEqual(['medium_nocrop', 'small_nocrop'])
  })

  it('leaves a release alone when it is run a second time', async () => {
    const worker = await testApp.moduleRef.resolve(AlbumArtThumbnailsJobService)
    withArtworkOnDisk()

    const release = await seedRelease('A Twice Run Release')
    await runTask(worker, release)
    const second = await runTask(worker, release)

    expect(second.status).toBe(JobTaskStatus.COMPLETED)
    expect(await sizesOf(release)).toEqual(['medium_nocrop', 'small_nocrop'])
  })

  it('selects releases that are missing a size and skips the ones that are not', async () => {
    const worker = await testApp.moduleRef.resolve(AlbumArtThumbnailsJobService)

    const incomplete = await seedRelease('Missing A Size', ['small_nocrop'])
    const complete = await seedRelease('Missing Nothing', ['small_nocrop', 'medium_nocrop'])

    const work = await worker.getWork([], 1000)

    expect(work).toContain(incomplete.id)
    expect(work).not.toContain(complete.id)
  })
})

describe('a release with no artwork at all', () => {
  /*
   * Recorded as a failure this left the whole job errored, which is why the job never ran
   * again and releases that only needed a size back never got one.
   */
  it('completes the task rather than erroring it', async () => {
    const worker = await testApp.moduleRef.resolve(AlbumArtThumbnailsJobService)
    withNoArtwork()

    const release = await seedRelease('A Release With No Art')
    const task = await runTask(worker, release)

    expect(task.status).toBe(JobTaskStatus.COMPLETED)
    expect(task.results?.message).toEqual(expect.stringContaining('artwork'))
    expect(await sizesOf(release)).toEqual([])
  })

  it('stops reporting it as remaining work for the rest of the run', async () => {
    const worker = await testApp.moduleRef.resolve(AlbumArtThumbnailsJobService)
    withNoArtwork()

    const release = await seedRelease('A Release Left Uncovered')
    expect(await worker.getWork([], 1000)).toContain(release.id)

    await runTask(worker, release)

    expect(await worker.getWork([], 1000)).not.toContain(release.id)
    expect(await worker.countWork([])).toBe(
      (await worker.getWork([], 10000)).length,
    )
  })

  it('completes rather than throwing when the release has no indexed file left', async () => {
    const worker = await testApp.moduleRef.resolve(AlbumArtThumbnailsJobService)

    const release = await releaseRepository.save({
      title: 'A Release With No Tracks',
      musicReleaseId: uuid(),
    } as Partial<MusicRelease>)

    const task = await runTask(worker, release)

    expect(task.status).toBe(JobTaskStatus.COMPLETED)
    expect(task.results?.message).toEqual(expect.stringContaining('no indexed track file'))
  })
})

describe('the generated thumbnail file name', () => {
  /*
   * Titles are free text, and a release called "Speakerboxxx/The Love Below" used to name a
   * directory that was not there, so its thumbnails were never written and the task still
   * reported itself completed.
   */
  it('carries no path separator from the release title', async () => {
    const worker = await testApp.moduleRef.resolve(AlbumArtThumbnailsJobService)

    jest.spyOn(musicReleaseService, 'getFileSystemArtwork').mockResolvedValue([])
    readEmbeddedMusicMetadata.mockResolvedValue({
      common: { picture: [{ data: Buffer.from([0xff, 0xd8, 0xff, 0xd9]) }] },
    })

    const release = await seedRelease('Speakerboxxx/The Love Below')
    const task = await runTask(worker, release)

    expect(task.status).toBe(JobTaskStatus.COMPLETED)

    const requested = (thumbnailService.createThumbnails as jest.Mock).mock.calls[0][0]
    expect(requested.fileName).not.toContain('/')
    expect(requested.fileName).not.toContain('\\')
    expect(await sizesOf(release)).toEqual(['medium_nocrop', 'small_nocrop'])
  })

  it('records an error when the thumbnails could not be written', async () => {
    const worker = await testApp.moduleRef.resolve(AlbumArtThumbnailsJobService)
    withArtworkOnDisk()

    jest.spyOn(thumbnailService, 'createThumbnails').mockResolvedValue({
      status: 'error',
      executionDuration: 1,
      files: {},
    })

    const release = await seedRelease('A Release Whose Art Would Not Write')
    const task = await runTask(worker, release)

    expect(task.status).toBe(JobTaskStatus.ERRORED)
    expect(await sizesOf(release)).toEqual([])
  })
})
