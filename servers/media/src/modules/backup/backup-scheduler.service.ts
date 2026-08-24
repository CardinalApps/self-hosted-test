import { Inject, Injectable, Logger, Optional } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { In, Repository } from 'typeorm'

import { DatabaseService } from '../database/database.service'
import { EventService } from '../event/event.service'
import { Job } from '../job/job.entity'
import { JobService } from '../job/job.service'
import { JobStatus, JobType } from '../job/enums'
import { OPTIONS } from '../../utils/options'

import { BackupConfig } from './entities/backup-config.entity'
import { BackupEvents } from './events'
import { DEFAULT_JITTER_WINDOW_MS, ScheduleSpec, nextOccurrenceAfter, scheduleJitterMs } from './schedule-math'

export const BACKUP_SCHEDULER_OPTIONS = 'BACKUP_SCHEDULER_OPTIONS'

export const DEFAULT_TICK_INTERVAL_MS = 60 * 1000

// Long enough for indexing and the rest of the boot chores to get out of the way first
export const DEFAULT_CATCH_UP_DELAY_MS = 90 * 1000

// Same set the rest of the module treats as "this backup is busy" (see backup.service.ts)
const LIVE_JOB_STATUSES = [
  JobStatus.DRAFT,
  JobStatus.PREPARING,
  JobStatus.IN_QUEUE,
  JobStatus.RUNNING,
  JobStatus.PAUSED,
]

export type BackupSchedulerOptions = {
  now?: () => Date,
  tickIntervalMs?: number,
  catchUpDelayMs?: number,
  jitterWindowMs?: number,
  timeZone?: string,
}

/**
 * Turns each enabled backup's interval into `IN_QUEUE` job rows.
 *
 * The whole mechanism is one coarse timer and one column: `nextRunAt` says when a backup is next
 * owed a run, and a due check that finds that instant in the past writes a job row. The existing
 * dispatcher picks the row up within seconds, so nothing here needs to know how a backup runs.
 */
@Injectable()
export class BackupSchedulerService {
  private tickTimer: NodeJS.Timeout | null = null
  private catchUpTimer: NodeJS.Timeout | null = null
  private missedAtBoot = new Set<number>()
  private jitterOffsetMs: number | null = null
  private pass: Promise<void> = Promise.resolve()

  private readonly now: () => Date
  private readonly tickIntervalMs: number
  private readonly catchUpDelayMs: number
  private readonly jitterWindowMs: number
  private readonly timeZone?: string

  constructor(
    @InjectRepository(BackupConfig) private readonly backupConfigRepository: Repository<BackupConfig>,
    @InjectRepository(Job) private readonly jobRepository: Repository<Job>,
    private readonly jobService: JobService,
    private readonly databaseService: DatabaseService,
    private readonly eventService: EventService,
    @Optional() @Inject(BACKUP_SCHEDULER_OPTIONS) options?: BackupSchedulerOptions,
  ) {
    this.now = options?.now ?? (() => new Date())
    this.tickIntervalMs = options?.tickIntervalMs ?? DEFAULT_TICK_INTERVAL_MS
    this.catchUpDelayMs = options?.catchUpDelayMs ?? DEFAULT_CATCH_UP_DELAY_MS
    this.jitterWindowMs = options?.jitterWindowMs ?? DEFAULT_JITTER_WINDOW_MS
    this.timeZone = options?.timeZone
  }

  async onModuleInit(): Promise<void> {
    this.eventService.subscribePrivate(this, BackupEvents.CONFIG_CHANGED, () => {
      void this.check({ firing: false })
    })

    this.tickTimer = setInterval(() => void this.checkSchedules(), this.tickIntervalMs)
    this.catchUpTimer = setTimeout(() => void this.check({ settling: true }), this.catchUpDelayMs)

    await this.findRunsMissedWhileOff()
  }

  /**
   * Brings every enabled backup's schedule up to date, and queues the runs that are owed.
   *
   * A config change only ever re-reads the schedules — starting a run is left to this check, so
   * saving a backup cannot queue one out from under the person who is still filling in the form.
   */
  async checkSchedules(): Promise<void> {
    await this.check({ firing: true })
  }

  async onModuleDestroy(): Promise<void> {
    if (this.tickTimer) {
      clearInterval(this.tickTimer)
      this.tickTimer = null
    }

    if (this.catchUpTimer) {
      clearTimeout(this.catchUpTimer)
      this.catchUpTimer = null
    }

    await this.pass
  }

  // Serialised, so an event arriving mid-pass cannot double-fire a backup the pass is already on
  private async check(options: { settling?: boolean, firing?: boolean } = {}): Promise<void> {
    this.pass = this.pass
      .catch(() => undefined)
      .then(() => this.evaluateAll(options.settling === true, options.firing !== false))

    await this.pass
  }

  private async evaluateAll(settling: boolean, firing: boolean): Promise<void> {
    const configs = await this.backupConfigRepository.find({ where: { enabled: true } })
    const settled = settling ? this.missedAtBoot : new Set<number>()

    if (settling) {
      this.missedAtBoot = new Set<number>()
    }

    for (const config of configs) {
      try {
        await this.evaluate(config, settled.has(config.id), firing)
      } catch (error) {
        Logger.warn(`Could not schedule the backup "${config.name}": ${(error as Error).message}`, 'Backups')
      }
    }
  }

  private async evaluate(config: BackupConfig, catchingUp: boolean, firing: boolean): Promise<void> {
    const now = this.now()
    const spec = this.specFor(config)

    // The initial seed: a backup that has never run is owed one from the moment it is set up.
    if (!config.lastRunAt) {
      if (firing) {
        await this.fire(config, spec, now)
      }

      return
    }

    const dueAt = this.dueAt(config, spec, now)

    if (config.nextRunAt?.getTime() !== dueAt.getTime()) {
      await this.backupConfigRepository.update({ id: config.id }, { nextRunAt: dueAt })
      config.nextRunAt = dueAt
    }

    if (!firing || now.getTime() < dueAt.getTime() + await this.jitter()) {
      return
    }

    /*
     * A run owed from before this boot waits for the settle delay, and then happens once no matter
     * how many intervals went by while the server was off — a week away is one backup to catch up
     * on, not seven.
     */
    if (this.missedAtBoot.has(config.id)) {
      return
    }

    if (catchingUp && !config.catchUpMissedRuns) {
      await this.reschedule(config, spec, now)
      return
    }

    await this.fire(config, spec, now)
  }

  /**
   * When this backup is next owed a run.
   *
   * A stored instant is kept as long as the schedule still lands on it, which is what makes a run
   * that came due during downtime survive the restart. Once the schedule itself changes the stored
   * instant belongs to the old one, and the new cadence starts from the edit.
   */
  private dueAt(config: BackupConfig, spec: ScheduleSpec, now: Date): Date {
    if (config.nextRunAt) {
      return this.isOccurrence(spec, config.nextRunAt) ? config.nextRunAt : nextOccurrenceAfter(spec, now)
    }

    return nextOccurrenceAfter(spec, config.lastRunAt ?? now)
  }

  private isOccurrence(spec: ScheduleSpec, instant: Date): boolean {
    return nextOccurrenceAfter(spec, new Date(instant.getTime() - 1)).getTime() === instant.getTime()
  }

  private async fire(config: BackupConfig, spec: ScheduleSpec, now: Date): Promise<void> {
    if (await this.hasLiveRun(config.backupConfigId)) {
      // Nothing is written down, so the next due check simply asks again.
      return
    }

    await this.jobService.createJob({
      createJobDto: {
        type: JobType.CLOUD_BACKUP,
        parameters: { backupConfigId: config.backupConfigId },
      },
    })

    const nextRunAt = nextOccurrenceAfter(spec, now)

    await this.backupConfigRepository.update({ id: config.id }, { lastRunAt: now, nextRunAt })
    config.lastRunAt = now
    config.nextRunAt = nextRunAt

    Logger.log(`Queued a scheduled run of the backup "${config.name}"`, 'Backups')
  }

  private async reschedule(config: BackupConfig, spec: ScheduleSpec, now: Date): Promise<void> {
    const nextRunAt = nextOccurrenceAfter(spec, now)

    await this.backupConfigRepository.update({ id: config.id }, { nextRunAt })
    config.nextRunAt = nextRunAt
  }

  private async findRunsMissedWhileOff(): Promise<void> {
    const configs = await this.backupConfigRepository.find({ where: { enabled: true } })
    const now = this.now().getTime()
    const jitter = await this.jitter()

    this.missedAtBoot = new Set(
      configs
        .filter((config) => config.lastRunAt && config.nextRunAt && config.nextRunAt.getTime() + jitter <= now)
        .map((config) => config.id),
    )
  }

  /*
   * Backup jobs are few even counting finished ones, and neither database can be asked to filter on
   * the `parameters` json column, so the rows are matched here instead (as backup.service.ts does).
   */
  private async hasLiveRun(backupConfigId: string): Promise<boolean> {
    const jobs = await this.jobRepository.find({
      where: { type: JobType.CLOUD_BACKUP, status: In(LIVE_JOB_STATUSES) },
    })

    return jobs.some((job) => job.parameters?.backupConfigId === backupConfigId)
  }

  private specFor(config: BackupConfig): ScheduleSpec {
    return {
      anchorAt: config.scheduleAnchorAt,
      every: config.scheduleEvery,
      unit: config.scheduleUnit,
      timeOfDay: config.scheduleTimeOfDay,
      timeZone: this.timeZone,
    }
  }

  private async jitter(): Promise<number> {
    if (this.jitterOffsetMs === null) {
      const instanceId = await this.databaseService.getOption(OPTIONS.INSTANCE_ID.name)

      this.jitterOffsetMs = scheduleJitterMs(String(instanceId ?? ''), this.jitterWindowMs)
    }

    return this.jitterOffsetMs
  }
}
