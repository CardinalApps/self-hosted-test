import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { In, Repository } from 'typeorm'
import {
  createRecoveryKit,
  defaultArgon2idParams,
  deriveKek,
  generateRootKey,
  wrapRootKey,
} from '@cardinalapps/backups'

import { DatabaseService } from '../database/database.service'
import { Job } from '../job/job.entity'
import { JobService } from '../job/job.service'
import { JobStatus, JobType } from '../job/enums'
import { OPTIONS } from '../../utils/options'
import { isRowId } from '../../utils/identifiers'
import { cloudRefusalMessage } from '../../utils/cloudRefusal'

import { BackupConfig } from './entities/backup-config.entity'
import { BackupsCloudError, BackupsCloudService } from './backups-cloud.service'
import { BackupsTokenRefresher } from './backups-token-refresher'
import { CreateBackupConfigDto } from './dtos/CreateBackupConfig.dto'
import { RestorePassphraseStore } from './restore-passphrase.store'
import { UpdateBackupConfigDto } from './dtos/UpdateBackupConfig.dto'
import { BackupsProxyResponse, TIMED_SCHEDULE_UNITS } from './types'

// A backup this server has already started and not yet finished. Starting a second run against the
// same config would upload the same files twice and race the first run's records.
const ACTIVE_JOB_STATUSES = [
  JobStatus.DRAFT,
  JobStatus.PREPARING,
  JobStatus.IN_QUEUE,
  JobStatus.RUNNING,
  JobStatus.PAUSED,
]

const BACKUP_JOB_TYPES = [JobType.CLOUD_BACKUP, JobType.CLOUD_RESTORE]

export type SetupResult = {
  config: BackupConfig,
  // base64 of the recovery kit file, returned once at setup and never retrievable again.
  recoveryKit?: string,
}

export type BackupStatus = {
  backupConfigId: string,
  enabled: boolean,
  encrypted: boolean,
  storageClass: string,
  lastRunAt: Date | null,
  nextRunAt: Date | null,
  lastSnapshotAt: Date | null,
  /* Whether this server holds the key to its own encrypted backup. Only means anything for an
     encrypted backup, where a restore without it has to ask for the passphrase instead. */
  rootKeyPresent: boolean,
  currentJob: BackupJobSummary | null,
  lastJob: BackupJobSummary | null,
}

/*
 * How the stored data goes. `scheduled` is the ordinary answer — the backup service holds the bytes
 * for a grace period and names the date it will drop them. `immediate` is what a backup that never
 * finished a run gets: there is nothing stored to hold, so nothing to wait for.
 */
export type ResetOutcome = 'scheduled' | 'immediate'

export type ResetResult = {
  outcome: ResetOutcome,
  // ISO 8601, and only for a scheduled removal — an immediate one has no date to report.
  deleteAt: string | null,
}

// The backup service's word for "this backup never finished a run, so nothing was ever stored"
const NEVER_COMPLETED = 'never_completed'

export type BackupJobSummary = {
  jobId: string,
  type: JobType,
  status: JobStatus,
  completedTasks: number,
  totalTasks: number,
  errorMessage: string | null,
  completedAt: Date | null,
}

@Injectable()
export class BackupService {
  constructor(
    @InjectRepository(BackupConfig) private readonly backupConfigRepository: Repository<BackupConfig>,
    @InjectRepository(Job) private readonly jobRepository: Repository<Job>,
    private readonly databaseService: DatabaseService,
    private readonly backupsCloudService: BackupsCloudService,
    private readonly tokenRefresher: BackupsTokenRefresher,
    private readonly jobService: JobService,
    private readonly restorePassphraseStore: RestorePassphraseStore,
  ) {}

  /**
   * Sets a backup up: mints this server's backup credential with the admin's cloud account,
   * registers the backup with the backup service, and only then writes anything down.
   *
   * No backup row is written until the cloud has accepted the registration, so a failed setup
   * leaves no half-configured backup behind — the same request can simply be made again. The
   * minted server token is stored before that point and is reused by a retry.
   */
  async createBackupConfig(dto: CreateBackupConfigDto, cloudJwt: string): Promise<SetupResult> {
    this.assertScheduleIsCoherent(dto.scheduleUnit, dto.scheduleTimeOfDay)

    const encrypted = dto.encrypted === true

    if (encrypted && !dto.passphrase) {
      throw new BadRequestException('An encrypted backup needs a passphrase.')
    }

    /*
     * One root key is stored for this server, so a second encrypted backup would overwrite the
     * first one's key, leaving it recoverable only from that backup's passphrase or recovery kit.
     */
    if (encrypted && await this.hasEncryptedConfig()) {
      throw new ConflictException('This server already has an encrypted backup.')
    }

    const instanceId = await this.databaseService.getOption(OPTIONS.INSTANCE_ID.name)

    if (!instanceId) {
      throw new BadRequestException('This server does not have an instance ID yet.')
    }

    await this.mintAndStoreServerToken(cloudJwt)

    let rootKey: Uint8Array | null = null
    let wrappedKey: string | null = null
    let argon2Params: Record<string, unknown> | null = null

    if (encrypted) {
      const params = defaultArgon2idParams()
      const kek = await deriveKek(dto.passphrase!, params)

      rootKey = generateRootKey()
      wrappedKey = Buffer.from(await wrapRootKey(rootKey, kek, params)).toString('base64')
      argon2Params = {
        memoryKiB: params.memoryKiB,
        iterations: params.iterations,
        parallelism: params.parallelism,
        salt: Buffer.from(params.salt).toString('base64'),
      }
    }

    const registered = await this.backupsCloudService.registerBackup({
      instanceId: instanceId as string,
      name: dto.name,
      encrypted,
      storageClass: dto.storageClass ?? 'standard',
      argon2Params,
      wrappedKey,
    })

    const config = await this.backupConfigRepository.save({
      name: dto.name,
      target: dto.target ?? 'cardinal',
      scheduleEvery: dto.scheduleEvery,
      scheduleUnit: dto.scheduleUnit,
      scheduleAnchorAt: new Date(),
      scheduleTimeOfDay: dto.scheduleTimeOfDay ?? null,
      libraryIds: dto.libraryIds ?? [],
      sectionMusic: dto.sectionMusic ?? false,
      sectionPhotos: dto.sectionPhotos ?? false,
      encrypted,
      storageClass: dto.storageClass ?? 'standard',
      enabled: dto.enabled ?? true,
      cloudBackupId: registered.backupId,
    })

    if (rootKey) {
      await this.databaseService.saveOption(
        OPTIONS.BACKUP_DATA_ROOT_KEY.name,
        Buffer.from(rootKey).toString('base64'),
      )
    }

    Logger.log(`Set up the backup "${config.name}"`, 'Backups')

    return {
      config,
      ...(rootKey
        ? {
            recoveryKit: Buffer.from(createRecoveryKit(rootKey, {
              backupId: registered.backupId,
              backupName: config.name,
              createdAt: new Date().toISOString(),
            })).toString('base64'),
          }
        : {}),
    }
  }

  async getBackupConfigs(): Promise<BackupConfig[]> {
    return await this.backupConfigRepository.find({ order: { createdAt: 'ASC' } })
  }

  async getBackupConfig(id: number | string): Promise<BackupConfig> {
    const config = await this.backupConfigRepository.findOne({
      where: isRowId(id) ? { id: Number(id) } : { backupConfigId: String(id) },
    })

    if (!config) {
      throw new NotFoundException('No such backup.')
    }

    return config
  }

  /**
   * Updates the parts of a backup that can change after it exists. The storage class and the
   * encryption choice are not among them: both decide how the bytes already in the cloud were
   * written, and neither can be reinterpreted after the fact.
   */
  async updateBackupConfig(id: number | string, dto: UpdateBackupConfigDto): Promise<BackupConfig> {
    const config = await this.getBackupConfig(id)

    if (dto.storageClass !== undefined && dto.storageClass !== config.storageClass) {
      throw new BadRequestException('A backup\'s storage class cannot be changed after it is created.')
    }

    if (dto.encrypted !== undefined && dto.encrypted !== config.encrypted) {
      throw new BadRequestException('A backup\'s encryption cannot be changed after it is created.')
    }

    const scheduleUnit = dto.scheduleUnit ?? config.scheduleUnit
    const scheduleTimeOfDay = dto.scheduleTimeOfDay === undefined
      ? config.scheduleTimeOfDay
      : dto.scheduleTimeOfDay

    this.assertScheduleIsCoherent(scheduleUnit, scheduleTimeOfDay)

    const changes: Partial<BackupConfig> = {}
    if (dto.name !== undefined) changes.name = dto.name
    if (dto.scheduleEvery !== undefined) changes.scheduleEvery = dto.scheduleEvery
    if (dto.scheduleUnit !== undefined) changes.scheduleUnit = dto.scheduleUnit
    if (dto.scheduleTimeOfDay !== undefined) changes.scheduleTimeOfDay = dto.scheduleTimeOfDay
    if (dto.libraryIds !== undefined) changes.libraryIds = dto.libraryIds
    if (dto.sectionMusic !== undefined) changes.sectionMusic = dto.sectionMusic
    if (dto.sectionPhotos !== undefined) changes.sectionPhotos = dto.sectionPhotos
    if (dto.enabled !== undefined) changes.enabled = dto.enabled

    // A schedule that changes phase re-anchors, so "every week" means weeks from now, not from setup.
    if (dto.scheduleEvery !== undefined || dto.scheduleUnit !== undefined) {
      changes.scheduleAnchorAt = new Date()
    }

    /*
     * Switching the schedule off stops future runs and nothing else — the backup, its snapshots and
     * its cloud registration all stay, and a run asked for by hand still works. The run the
     * scheduler was holding is dropped rather than kept: switching back on re-anchors, so the
     * cadence starts from the resume instead of firing off a backup that came due during the pause.
     */
    if (dto.enabled !== undefined && dto.enabled !== config.enabled) {
      changes.nextRunAt = null

      if (dto.enabled) {
        changes.scheduleAnchorAt = new Date()
      }
    }

    await this.backupConfigRepository.update({ id: config.id }, changes)

    return await this.getBackupConfig(config.id)
  }

  /**
   * Removes a backup here and flags it for deletion in the cloud. The cloud is told first: a local
   * row dropped on its own would leave the stored bytes with nothing left to ask for their removal.
   */
  async deleteBackupConfig(id: number | string): Promise<void> {
    const config = await this.getBackupConfig(id)

    if (config.cloudBackupId) {
      const response = await this.backupsCloudService.request(`/backups/${config.cloudBackupId}`, 'DELETE')

      // 404 is the service saying it is already gone, which is the state this is trying to reach.
      if (response.status !== 200 && response.status !== 404) {
        throw new BackupsCloudError(
          `The backup service returned ${response.status} while deleting the backup`,
          response.status,
        )
      }
    }

    await this.forgetLocally(config)
  }

  /**
   * Puts this server back to never having had a backup: the cloud is asked to let the stored data
   * go, and only once it has agreed is the local configuration — the schedule, the sections and the
   * key to an encrypted backup — dropped.
   *
   * The order is the safety property. The local row holds the only name this server has for the
   * bytes in the cloud, so dropping it before the cloud has agreed would strand them: nothing left
   * here could ask about them again. A refusal or an unreachable cloud therefore leaves everything
   * exactly as it was and reports the failure, which is a reset the admin can simply retry.
   */
  async resetBackup(id: number | string): Promise<ResetResult> {
    const config = await this.getBackupConfig(id)

    const result = config.cloudBackupId
      ? await this.releaseStoredData(config.cloudBackupId)
      : { outcome: 'immediate' as ResetOutcome, deleteAt: null }

    await this.forgetLocally(config)

    Logger.log(`Reset the backup "${config.name}"`, 'Backups')

    return result
  }

  /**
   * What the Admin app's status section reads: the schedule's own dates plus whatever the jobs
   * system knows about this backup's runs.
   */
  async getStatus(id: number | string): Promise<BackupStatus> {
    const config = await this.getBackupConfig(id)
    const jobs = await this.getJobsForConfig(config.backupConfigId)

    const currentJob = jobs.find((job) => ACTIVE_JOB_STATUSES.includes(job.status)) ?? null

    // Deleting the last encrypted backup blanks this option rather than dropping the row
    const rootKey = await this.databaseService.getOption(OPTIONS.BACKUP_DATA_ROOT_KEY.name)

    return {
      backupConfigId: config.backupConfigId,
      enabled: config.enabled,
      encrypted: config.encrypted,
      storageClass: config.storageClass,
      lastRunAt: config.lastRunAt ?? null,
      nextRunAt: config.nextRunAt ?? null,
      lastSnapshotAt: config.lastSnapshotAt ?? null,
      rootKeyPresent: !!rootKey,
      currentJob: currentJob ? summarizeJob(currentJob) : null,
      lastJob: jobs[0] ? summarizeJob(jobs[0]) : null,
    }
  }

  /**
   * Lists the backup's snapshots, as the backup service reports them.
   */
  async listSnapshots(id: number | string): Promise<BackupsProxyResponse> {
    const config = await this.getBackupConfig(id)

    if (!config.cloudBackupId) {
      throw new BadRequestException('This backup has not finished being set up.')
    }

    return await this.backupsCloudService.request(`/backups/${config.cloudBackupId}/snapshots`, 'GET')
  }

  /**
   * Queues a backup run. The jobs dispatcher picks the row up within a few seconds; nothing here
   * waits for it.
   */
  async triggerBackup(id: number | string): Promise<Job> {
    const config = await this.getBackupConfig(id)
    await this.assertNothingRunning(config.backupConfigId)

    return await this.jobService.createJob({
      createJobDto: {
        type: JobType.CLOUD_BACKUP,
        parameters: { backupConfigId: config.backupConfigId },
      },
    })
  }

  /**
   * Queues a restore of one snapshot. A passphrase, when the caller supplies one, is handed to the
   * job in memory rather than written into the job row.
   */
  async triggerRestore(id: number | string, snapshotId: string, passphrase?: string): Promise<Job> {
    const config = await this.getBackupConfig(id)
    await this.assertNothingRunning(config.backupConfigId)

    const job = await this.jobService.createJob({
      createJobDto: {
        type: JobType.CLOUD_RESTORE,
        parameters: { backupConfigId: config.backupConfigId, snapshotId },
      },
    })

    if (passphrase) {
      this.restorePassphraseStore.put(job.jobId, passphrase)
    }

    return job
  }

  /*
   * Asks the backup service to let this backup's stored data go, and reports how it will happen.
   * Anything other than an agreement throws, which is what keeps the caller from writing.
   */
  private async releaseStoredData(cloudBackupId: string): Promise<ResetResult> {
    const response = await this.backupsCloudService.request(
      `/backups/${cloudBackupId}/schedule-deletion`,
      'POST',
    )

    const body = response.body as { deleteAt?: string, error?: string, message?: string } | null

    if (response.status === 200) {
      return { outcome: 'scheduled', deleteAt: body?.deleteAt ?? null }
    }

    /* Nothing was ever stored, so there is no grace period to serve and nothing for the account to
       come back for — the registration is dropped outright instead. */
    if (response.status === 409 && body?.error === NEVER_COMPLETED) {
      const deleted = await this.backupsCloudService.request(`/backups/${cloudBackupId}`, 'DELETE')

      // 404 is the service saying it is already gone, which is the state this is trying to reach.
      if (deleted.status !== 200 && deleted.status !== 404) {
        throw new BackupsCloudError(
          `The backup service returned ${deleted.status} while deleting the backup`,
          deleted.status,
        )
      }

      return { outcome: 'immediate', deleteAt: null }
    }

    throw new BackupsCloudError(
      body?.message || body?.error || `The backup service returned ${response.status} while scheduling the backup's deletion`,
      response.status,
      body?.error,
    )
  }

  /*
   * Drops everything this server holds about a backup. The key is blanked rather than deleted, and
   * only once no encrypted backup is left to need it.
   */
  private async forgetLocally(config: BackupConfig): Promise<void> {
    await this.backupConfigRepository.delete({ id: config.id })

    if (config.encrypted && !(await this.hasEncryptedConfig())) {
      await this.databaseService.saveOption(OPTIONS.BACKUP_DATA_ROOT_KEY.name, '')
    }
  }

  // Mints the backup credential and stores it, so the refresher can trade it for access tokens
  private async mintAndStoreServerToken(cloudJwt: string): Promise<void> {
    const response = await this.backupsCloudService.mintServerToken(cloudJwt)
    const body = await response.json().catch(() => null)

    if (response.status !== 201 || !body?.serverToken) {
      throw new BackupsCloudError(
        cloudRefusalMessage(body, `Cloud IDP returned ${response.status} while issuing a backup credential`),
        response.status,
        body?.code,
      )
    }

    await this.databaseService.saveOption(OPTIONS.BACKUP_SERVER_TOKEN.name, body.serverToken)
    this.tokenRefresher.clear()
  }

  private async hasEncryptedConfig(): Promise<boolean> {
    return await this.backupConfigRepository.countBy({ encrypted: true }) > 0
  }

  private async assertNothingRunning(backupConfigId: string): Promise<void> {
    const jobs = await this.getJobsForConfig(backupConfigId, ACTIVE_JOB_STATUSES)

    if (jobs.length) {
      throw new ConflictException('This backup is already running.')
    }
  }

  /*
   * Jobs carry their config in the `parameters` json column, which SQLite and PostgreSQL cannot be
   * asked to filter on in one query. Backup jobs are few even counting finished ones, so the
   * column is read back and matched here instead of writing two dialect-specific queries.
   */
  private async getJobsForConfig(backupConfigId: string, statuses?: JobStatus[]): Promise<Job[]> {
    const jobs = await this.jobRepository.find({
      where: {
        type: In(BACKUP_JOB_TYPES),
        ...(statuses ? { status: In(statuses) } : {}),
      },
      order: { createdAt: 'DESC' },
    })

    return jobs.filter((job) => job.parameters?.backupConfigId === backupConfigId)
  }

  // An hourly backup has no one time of day to run at, so naming one is a contradiction, not a hint
  private assertScheduleIsCoherent(unit: string, timeOfDay?: string | null): void {
    if (timeOfDay && !TIMED_SCHEDULE_UNITS.includes(unit as never)) {
      throw new BadRequestException('A time of day cannot be set on an hourly schedule.')
    }
  }
}

function summarizeJob(job: Job): BackupJobSummary {
  return {
    jobId: job.jobId,
    type: job.type,
    status: job.status,
    completedTasks: job.completedTasks,
    totalTasks: job.totalTasks,
    errorMessage: job.errorMessage ?? null,
    completedAt: job.completedAt ?? null,
  }
}
