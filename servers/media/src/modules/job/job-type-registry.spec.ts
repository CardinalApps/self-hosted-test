import {
  getJobTypeDescriptor,
  getResumableJobTypes,
  getTaskConcurrency,
  isJobTypeResumable,
  jobTypeDescriptors,
} from './job-type-registry'

import { JobType } from './enums'

afterEach(() => {
  delete jobTypeDescriptors[JobType.GENERATE_WAVEFORMS]
})

describe('task concurrency resolution', () => {
  it('resolves an unregistered type to one task at a time', () => {
    expect(getTaskConcurrency(JobType.PHOTO_THUMBNAILS)).toBe(1)
  })

  it('resolves a registered type to its own value', () => {
    jobTypeDescriptors[JobType.GENERATE_WAVEFORMS] = { taskConcurrency: 4 }

    expect(getTaskConcurrency(JobType.GENERATE_WAVEFORMS)).toBe(4)
  })

  it('falls back to the defaults for a type that is not a job type at all', () => {
    expect(getTaskConcurrency(undefined)).toBe(1)
  })

  it('runs a cloud backup several tasks at a time', () => {
    expect(getTaskConcurrency(JobType.CLOUD_BACKUP)).toBeGreaterThan(1)
  })

  it('runs a cloud restore several tasks at a time', () => {
    expect(getTaskConcurrency(JobType.CLOUD_RESTORE)).toBeGreaterThan(1)
  })

  it('overlaps a handful of video probes', () => {
    expect(getTaskConcurrency(JobType.VIDEO_PROBE)).toBeGreaterThan(1)
  })

  it('leaves the four job types that ship today serial', () => {
    const types = [
      JobType.ALBUM_ART_THUMBNAILS,
      JobType.PHOTO_THUMBNAILS,
      JobType.PHOTO_VARIATIONS,
      JobType.GENERATE_WAVEFORMS,
    ]

    types.forEach((type) => expect(getTaskConcurrency(type)).toBe(1))
  })
})

describe('resumable resolution', () => {
  it('resolves an unregistered type to not resumable', () => {
    expect(isJobTypeResumable(JobType.PHOTO_VARIATIONS)).toBe(false)
  })

  it('resolves a registered type to its own value', () => {
    jobTypeDescriptors[JobType.GENERATE_WAVEFORMS] = { resumable: true }

    expect(isJobTypeResumable(JobType.GENERATE_WAVEFORMS)).toBe(true)
  })

  it('reports the registered resumable types, and only those', () => {
    expect(getResumableJobTypes()).toEqual([JobType.CLOUD_BACKUP, JobType.CLOUD_RESTORE, JobType.VIDEO_PROBE])

    jobTypeDescriptors[JobType.GENERATE_WAVEFORMS] = { resumable: true }

    expect(getResumableJobTypes()).toContain(JobType.GENERATE_WAVEFORMS)
    expect(getResumableJobTypes()).toContain(JobType.CLOUD_BACKUP)
  })
})

describe('the descriptor of a partially registered type', () => {
  it('keeps the defaults for whatever the registration left out', () => {
    jobTypeDescriptors[JobType.GENERATE_WAVEFORMS] = { taskConcurrency: 4 }

    expect(getJobTypeDescriptor(JobType.GENERATE_WAVEFORMS)).toEqual({
      taskConcurrency: 4,
      resumable: false,
    })
  })
})
