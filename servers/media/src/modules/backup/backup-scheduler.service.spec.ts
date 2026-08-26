import { BackupSchedulerService, BackupSchedulerOptions } from './backup-scheduler.service'
import { BackupEvents } from './events'
import { DEFAULT_JITTER_WINDOW_MS, scheduleJitterMs } from './schedule-math'
import { BackupConfig } from './entities/backup-config.entity'
import { Job } from '../job/job.entity'
import { JobService } from '../job/job.service'
import { JobStatus, JobType } from '../job/enums'
import { DatabaseService } from '../database/database.service'
import { EventService } from '../event/event.service'
import { OPTIONS } from '../../utils/options'

const INSTANCE_ID = 'instance-under-test'
const TORONTO = 'America/Toronto'
const TICK_MS = 60_000
const CATCH_UP_DELAY_MS = 90_000
const MINUTES_PER_DAY = 60 * 24

// A minute after the anchor's time of day, so a daily schedule anchored on the 1st is due
const BOOT_AT = new Date('2026-03-02T05:01:00.000Z')

let currentTime = BOOT_AT.getTime()

function makeConfig(overrides: Partial<BackupConfig> = {}): BackupConfig {
  return {
    id: 1,
    backupConfigId: 'config-1',
    name: 'Nightly',
    scheduleEvery: 1,
    scheduleUnit: 'day',
    scheduleAnchorAt: new Date('2026-03-01T05:00:00.000Z'),
    scheduleTimeOfDay: null,
    enabled: true,
    catchUpMissedRuns: true,
    lastRunAt: null,
    nextRunAt: null,
    ...overrides,
  } as unknown as BackupConfig
}

function makeHarness(configs: BackupConfig[], options: Partial<BackupSchedulerOptions> = {}) {
  const jobs: Job[] = []

  const backupConfigRepository = {
    find: jest.fn(async ({ where }: { where?: { enabled?: boolean } } = {}) => (
      where?.enabled === undefined ? [...configs] : configs.filter((config) => config.enabled === where.enabled)
    )),
    findOneBy: jest.fn(async ({ id }: { id: number }) => configs.find((config) => config.id === id) ?? null),
    update: jest.fn(async ({ id }: { id: number }, changes: Partial<BackupConfig>) => {
      const config = configs.find((candidate) => candidate.id === id)

      if (config) {
        Object.assign(config, changes)
      }

      return { affected: config ? 1 : 0 }
    }),
  }

  const jobRepository = {
    find: jest.fn(async ({ where }: { where?: { status?: { value?: JobStatus[] } } } = {}) => {
      const statuses = where?.status?.value

      return jobs.filter((job) => (
        job.type === JobType.CLOUD_BACKUP && (!statuses || statuses.includes(job.status))
      ))
    }),
  }

  const jobService = {
    createJob: jest.fn(async ({ createJobDto }: { createJobDto: { type: JobType, parameters?: object } }) => {
      const job = {
        id: jobs.length + 1,
        jobId: `job-${jobs.length + 1}`,
        type: createJobDto.type,
        status: JobStatus.IN_QUEUE,
        parameters: createJobDto.parameters,
      } as unknown as Job

      jobs.push(job)

      return job
    }),
  }

  const databaseService = {
    getOption: jest.fn(async (name: string) => (name === OPTIONS.INSTANCE_ID.name ? INSTANCE_ID : null)),
  }

  const subscribers: Record<string, ((payload: unknown) => void)[]> = {}
  const eventService = {
    subscribePrivate: jest.fn((_instance: unknown, type: string, subscriber: (payload: unknown) => void) => {
      subscribers[type] = [...(subscribers[type] ?? []), subscriber]
    }),
    emitPrivate: jest.fn((type: string, payload?: unknown) => {
      (subscribers[type] ?? []).forEach((subscriber) => subscriber(payload))
    }),
  }

  const service = new BackupSchedulerService(
    backupConfigRepository as never,
    jobRepository as never,
    jobService as unknown as JobService,
    databaseService as unknown as DatabaseService,
    eventService as unknown as EventService,
    {
      now: () => new Date(currentTime),
      tickIntervalMs: TICK_MS,
      catchUpDelayMs: CATCH_UP_DELAY_MS,
      jitterWindowMs: 0,
      timeZone: TORONTO,
      ...options,
    },
  )

  return { service, jobs, jobService, backupConfigRepository, eventService, configs }
}

// @types/jest is still on v28, which predates jest.advanceTimersByTimeAsync
async function flush(passes = 30): Promise<void> {
  for (let pass = 0; pass < passes; pass++) {
    await Promise.resolve()
  }
}

async function advance(ms: number): Promise<void> {
  currentTime += ms
  jest.advanceTimersByTime(ms)
  await flush()
}

// Runs a due check at whatever the injected clock currently reads, without moving it
async function tickInPlace(): Promise<void> {
  jest.advanceTimersByTime(TICK_MS)
  await flush()
}

function backupJobs(jobs: Job[]): Job[] {
  return jobs.filter((job) => job.type === JobType.CLOUD_BACKUP)
}

function forConfig(jobs: Job[], backupConfigId: string): Job[] {
  return backupJobs(jobs).filter((job) => job.parameters!.backupConfigId === backupConfigId)
}

beforeEach(() => {
  currentTime = BOOT_AT.getTime()
  jest.useFakeTimers()
})

afterEach(() => {
  jest.useRealTimers()
  jest.clearAllMocks()
})

describe('BackupSchedulerService', () => {
  describe('firing', () => {
    it('seeds a backup that has never run on the first due check', async () => {
      const { service, jobs } = makeHarness([makeConfig()])

      await service.onModuleInit()
      await advance(TICK_MS)

      expect(backupJobs(jobs)).toHaveLength(1)
      expect(jobs[0].status).toBe(JobStatus.IN_QUEUE)
      expect(jobs[0].type).toBe(JobType.CLOUD_BACKUP)
      expect(jobs[0].parameters).toEqual({ backupConfigId: 'config-1' })

      await service.onModuleDestroy()
    })

    it('records the run and the next occurrence when it fires', async () => {
      const config = makeConfig()
      const { service } = makeHarness([config])

      await service.onModuleInit()
      await advance(TICK_MS)

      expect(config.lastRunAt).toEqual(new Date(currentTime))
      expect(config.nextRunAt!.toISOString()).toBe('2026-03-03T05:00:00.000Z')

      await service.onModuleDestroy()
    })

    it('fires exactly once per interval as time passes', async () => {
      const config = makeConfig({
        lastRunAt: new Date('2026-03-02T05:00:00.000Z'),
        nextRunAt: new Date('2026-03-03T05:00:00.000Z'),
      })
      const { service, jobs } = makeHarness([config])

      await service.onModuleInit()

      for (let minute = 0; minute < MINUTES_PER_DAY * 3; minute++) {
        await advance(TICK_MS)
        backupJobs(jobs).forEach((job) => { job.status = JobStatus.COMPLETED })
      }

      expect(backupJobs(jobs)).toHaveLength(3)

      await service.onModuleDestroy()
    })

    it('does not fire a disabled backup', async () => {
      const { service, jobs } = makeHarness([makeConfig({ enabled: false })])

      await service.onModuleInit()
      await advance(TICK_MS * 5)

      expect(backupJobs(jobs)).toHaveLength(0)

      await service.onModuleDestroy()
    })

    it('honours a time of day', async () => {
      const config = makeConfig({
        scheduleTimeOfDay: '21:10',
        lastRunAt: new Date('2026-03-02T02:10:00.000Z'),
      })
      const { service, jobs } = makeHarness([config])

      await service.onModuleInit()
      await advance(TICK_MS)

      // 21:10 local on the 2nd is still hours away
      expect(backupJobs(jobs)).toHaveLength(0)
      expect(config.nextRunAt!.toISOString()).toBe('2026-03-03T02:10:00.000Z')

      await service.onModuleDestroy()
    })
  })

  describe('suppression', () => {
    it('does not queue a second run while one is already live', async () => {
      const config = makeConfig()
      const { service, jobs } = makeHarness([config])

      await service.onModuleInit()
      await advance(TICK_MS)

      const scheduled = config.nextRunAt!
      const ranAt = config.lastRunAt!

      // The seeded run is still sitting in the queue when the next interval comes around
      await advance(TICK_MS * MINUTES_PER_DAY)

      expect(backupJobs(jobs)).toHaveLength(1)
      expect(config.nextRunAt).toEqual(scheduled)
      expect(config.lastRunAt).toEqual(ranAt)

      await service.onModuleDestroy()
    })

    it('fires again once the live run finishes', async () => {
      const config = makeConfig()
      const { service, jobs } = makeHarness([config])

      await service.onModuleInit()
      await advance(TICK_MS)
      await advance(TICK_MS * MINUTES_PER_DAY)

      jobs.forEach((job) => { job.status = JobStatus.COMPLETED })
      await advance(TICK_MS)

      expect(backupJobs(jobs)).toHaveLength(2)

      await service.onModuleDestroy()
    })

    it.each([JobStatus.IN_QUEUE, JobStatus.PREPARING, JobStatus.RUNNING, JobStatus.PAUSED])(
      'treats a %s run as live',
      async (status) => {
        const config = makeConfig()
        const { service, jobs } = makeHarness([config])

        await service.onModuleInit()
        await advance(TICK_MS)
        jobs.forEach((job) => { job.status = status })

        await advance(TICK_MS * MINUTES_PER_DAY)

        expect(backupJobs(jobs)).toHaveLength(1)

        await service.onModuleDestroy()
      },
    )

    it('leaves other backups alone when one is suppressed', async () => {
      const busy = makeConfig()
      const idle = makeConfig({ id: 2, backupConfigId: 'config-2' })
      const { service, jobs } = makeHarness([busy, idle])

      await service.onModuleInit()
      await advance(TICK_MS)

      expect(backupJobs(jobs)).toHaveLength(2)

      forConfig(jobs, 'config-2').forEach((job) => { job.status = JobStatus.COMPLETED })

      await advance(TICK_MS * MINUTES_PER_DAY)

      expect(forConfig(jobs, 'config-1')).toHaveLength(1)
      expect(forConfig(jobs, 'config-2')).toHaveLength(2)

      await service.onModuleDestroy()
    })
  })

  describe('jitter', () => {
    it('waits out this instance\'s offset before firing', async () => {
      const scheduled = new Date('2026-03-02T05:00:00.000Z').getTime()
      const offset = scheduleJitterMs(INSTANCE_ID)
      const config = makeConfig({
        lastRunAt: new Date('2026-03-01T05:00:00.000Z'),
        nextRunAt: new Date(scheduled),
      })
      const { service, jobs } = makeHarness([config], { jitterWindowMs: DEFAULT_JITTER_WINDOW_MS })

      currentTime = scheduled - TICK_MS
      await service.onModuleInit()

      currentTime = scheduled + offset - 1000
      await tickInPlace()

      expect(backupJobs(jobs)).toHaveLength(0)

      currentTime = scheduled + offset + 1000
      await tickInPlace()

      expect(backupJobs(jobs)).toHaveLength(1)

      await service.onModuleDestroy()
    })

    it('keeps the persisted next run un-jittered', async () => {
      const config = makeConfig()
      const { service } = makeHarness([config], { jitterWindowMs: DEFAULT_JITTER_WINDOW_MS })

      await service.onModuleInit()
      await advance(TICK_MS * 30)

      expect(config.nextRunAt!.toISOString()).toBe('2026-03-03T05:00:00.000Z')

      await service.onModuleDestroy()
    })
  })

  describe('boot catch-up', () => {
    const missedConfig = () => makeConfig({
      scheduleAnchorAt: new Date('2026-02-20T05:00:00.000Z'),
      lastRunAt: new Date('2026-02-25T05:00:00.000Z'),
      nextRunAt: new Date('2026-02-26T05:00:00.000Z'),
    })

    it('waits for the settle delay before catching up', async () => {
      const { service, jobs } = makeHarness([missedConfig()])

      await service.onModuleInit()
      await advance(TICK_MS)

      expect(backupJobs(jobs)).toHaveLength(0)

      await advance(CATCH_UP_DELAY_MS)

      expect(backupJobs(jobs)).toHaveLength(1)

      await service.onModuleDestroy()
    })

    it('queues one catch-up however many intervals were missed, then re-anchors forward', async () => {
      const config = missedConfig()
      const { service, jobs } = makeHarness([config])

      await service.onModuleInit()
      await advance(CATCH_UP_DELAY_MS * 2)

      expect(backupJobs(jobs)).toHaveLength(1)
      expect(config.lastRunAt!.getTime()).toBe(currentTime)
      expect(config.nextRunAt!.getTime()).toBeGreaterThan(currentTime)

      await service.onModuleDestroy()
    })

    it('re-anchors without firing when catch-up is switched off', async () => {
      const config = missedConfig()
      config.catchUpMissedRuns = false
      const { service, jobs } = makeHarness([config])

      await service.onModuleInit()
      await advance(CATCH_UP_DELAY_MS * 2)

      expect(backupJobs(jobs)).toHaveLength(0)
      expect(config.nextRunAt!.getTime()).toBeGreaterThan(currentTime)
      expect(config.lastRunAt).toEqual(new Date('2026-02-25T05:00:00.000Z'))

      await service.onModuleDestroy()
    })

    /* A backup whose schedule was switched off keeps its last run and loses its next one, and
       neither the settle pass nor a later tick may turn that into a run it is owed. */
    it('does not catch up a backup whose schedule was switched off', async () => {
      const config = missedConfig()
      config.enabled = false
      config.nextRunAt = null

      const { service, jobs } = makeHarness([config])

      await service.onModuleInit()
      await advance(CATCH_UP_DELAY_MS * 2)
      await advance(MINUTES_PER_DAY * TICK_MS)

      expect(backupJobs(jobs)).toHaveLength(0)
      expect(config.nextRunAt).toBeNull()

      await service.onModuleDestroy()
    })

    it('does not treat a backup that has never run as a missed run', async () => {
      const { service, jobs } = makeHarness([makeConfig()])

      await service.onModuleInit()
      await advance(TICK_MS)

      expect(backupJobs(jobs)).toHaveLength(1)

      await service.onModuleDestroy()
    })
  })

  describe('re-registration', () => {
    it('picks up a changed interval without a restart', async () => {
      const config = makeConfig({
        lastRunAt: new Date('2026-03-01T05:00:00.000Z'),
        nextRunAt: new Date('2026-03-02T05:00:00.000Z'),
      })
      const { service, eventService, jobs } = makeHarness([config])

      await service.onModuleInit()
      await advance(CATCH_UP_DELAY_MS)

      expect(backupJobs(jobs)).toHaveLength(1)

      config.scheduleEvery = 4
      config.scheduleUnit = 'week'
      config.scheduleAnchorAt = new Date(currentTime)

      eventService.emitPrivate(BackupEvents.CONFIG_CHANGED, { backupConfigId: 'config-1' })
      await flush()
      jobs.forEach((job) => { job.status = JobStatus.COMPLETED })

      // Four weeks on from the edit, at the same local time either side of the daylight saving change
      expect(config.nextRunAt!.toISOString()).toBe('2026-03-30T04:02:30.000Z')

      await advance(TICK_MS * MINUTES_PER_DAY * 7)

      expect(backupJobs(jobs)).toHaveLength(1)

      await service.onModuleDestroy()
    })

    it('does not start a run of its own when a backup is announced', async () => {
      const { service, eventService, jobs, configs } = makeHarness([])

      await service.onModuleInit()
      configs.push(makeConfig())

      eventService.emitPrivate(BackupEvents.CONFIG_CHANGED, { backupConfigId: 'config-1' })
      await flush()

      // Saving a backup must not queue a run out from under the person still setting it up
      expect(backupJobs(jobs)).toHaveLength(0)

      await advance(TICK_MS)

      expect(backupJobs(jobs)).toHaveLength(1)

      await service.onModuleDestroy()
    })

    it('stops firing a deleted backup', async () => {
      const config = makeConfig({ lastRunAt: new Date('2026-03-01T05:00:00.000Z') })
      const { service, eventService, jobs, configs } = makeHarness([config])

      await service.onModuleInit()
      configs.splice(0, 1)

      eventService.emitPrivate(BackupEvents.CONFIG_CHANGED, {})
      await flush()
      await advance(TICK_MS * MINUTES_PER_DAY * 2)

      expect(backupJobs(jobs)).toHaveLength(0)

      await service.onModuleDestroy()
    })
  })

  describe('lifecycle', () => {
    it('subscribes to config changes on init', async () => {
      const { service, eventService } = makeHarness([])

      await service.onModuleInit()

      expect(eventService.subscribePrivate).toHaveBeenCalledWith(
        service,
        BackupEvents.CONFIG_CHANGED,
        expect.any(Function),
      )

      await service.onModuleDestroy()
    })

    it('stops checking once the module is destroyed', async () => {
      const config = makeConfig({ lastRunAt: new Date('2026-03-01T05:00:00.000Z') })
      const { service, jobs } = makeHarness([config])

      await service.onModuleInit()
      await service.onModuleDestroy()

      await advance(TICK_MS * MINUTES_PER_DAY * 2)

      expect(backupJobs(jobs)).toHaveLength(0)
      expect(jest.getTimerCount()).toBe(0)
    })
  })
})
