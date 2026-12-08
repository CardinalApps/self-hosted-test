import { createHash } from 'crypto'
import { createReadStream } from 'fs'
import { Injectable, Scope } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { Repository } from 'typeorm'
import {
  MANIFEST_FORMAT_VERSION,
  ManifestEntry,
  ciphertextLength,
  deriveContentId,
  deriveContentIdE2E,
  deriveFileKey,
  encryptFile,
  manifestPath,
  writeManifest,
} from '@cardinalapps/backups'

import { Job } from '../job.entity'
import { JobTask } from '../job-task.entity'
import { JobTaskStatus, JobTaskType } from '../enums'
import { JobProcessor } from '../types'

import { File } from '../../indexing/entities/file.entity'
import { FileHasherService } from '../../indexing/file-hasher.service'
import { Library } from '../../library/library.entity'
import { LibraryService } from '../../library/library.service'
import { DatabaseService } from '../../database/database.service'
import { SettingsService } from '../../settings/settings.service'
import { CardinalApp } from '../../../utils/apps'
import { OPTIONS } from '../../../utils/options'
import { describeError, retryOutbound } from '../../../utils/outbound'

import { BackupConfig } from '../../backup/entities/backup-config.entity'
import { BackupRecord } from '../../backup/entities/backup-record.entity'
import { BackupManifestBuilder } from '../../backup/backup-manifest.builder'
import { BackupSessionClient, BackupSessionRefusedError } from '../../backup/backup-session.client'
import {
  BackupWorkScope,
  applyBackupWorkPredicate,
  libraryPathPrefix,
  plannedTransferBytes,
} from '../../backup/backup-work.query'
import { TokenBucket, resolveUploadLimit, throttleUpload } from '../../backup/upload-throttle'

// How many candidates are hashed and measured at a time while the run is being planned
const PLAN_PAGE_SIZE = 200

/*
 * Knobs. A finalize that fails throws away a whole uploaded snapshot, so both of its hops are worth
 * a few seconds of patience. Repeating either is safe: the gateway stores a manifest create-only
 * and answers a repeat of the same bytes with `already_exists`, and the cloud claims a session
 * exactly once, so a commit that landed answers a repeat with `session_ended`.
 */
export const FINALIZE_ATTEMPTS = 3
export const FINALIZE_RETRY_DELAY_MS = 2000

type RunState = {
  config: BackupConfig,
  libraries: Library[],
  scope: BackupWorkScope,
  // Present only for an end-to-end encrypted backup, where it never leaves this machine
  rootKey: Uint8Array | null,
  snapshotAt: Date,
  /*
   * One allowance for the whole run, or null when the limit is switched off. The run's tasks upload
   * at the same time, so a bucket each would let the run go as fast as the limit times the
   * concurrency.
   */
  uploadBucket: TokenBucket | null,
}

/**
 * The cloud_backup job: plan a run from the database, upload what the cloud does not already hold,
 * then write the snapshot's manifest and commit it.
 *
 * Which files are work is a pure database question — a file in an enabled section, under a selected
 * library, with no record of having been uploaded or a record that no longer describes it — so the
 * job resumes after a crash by asking the same question again.
 */
@Injectable({ scope: Scope.TRANSIENT })
export class CloudBackupJobService implements JobProcessor {
  constructor(
    @InjectRepository(JobTask)
    private readonly jobTaskRepository: Repository<JobTask>,
    @InjectRepository(File)
    private readonly fileRepository: Repository<File>,
    @InjectRepository(BackupConfig)
    private readonly backupConfigRepository: Repository<BackupConfig>,
    @InjectRepository(BackupRecord)
    private readonly backupRecordRepository: Repository<BackupRecord>,
    private readonly libraryService: LibraryService,
    private readonly fileHasherService: FileHasherService,
    private readonly databaseService: DatabaseService,
    private readonly manifestBuilder: BackupManifestBuilder,
    private readonly sessionClient: BackupSessionClient,
    private readonly settingsService: SettingsService,
  ) {}

  private run: RunState | null = null

  // The finalize backoff, mutable so tests do not have to wait out real seconds
  static retryDelayMs = FINALIZE_RETRY_DELAY_MS

  /**
   * Everything that has to be true before the first byte moves: the config resolves, the files it
   * covers are hashed and measured, and the cloud has agreed to accept the plan.
   */
  async cloudNegotiate(job: Job): Promise<void> {
    const config = await this.loadConfig(job)
    const libraries = await this.resolveLibraries(config)

    const scope: BackupWorkScope = {
      backupConfigId: config.backupConfigId,
      sectionMusic: config.sectionMusic,
      sectionPhotos: config.sectionPhotos,
      musicPathPrefixes: libraries.flatMap((library) => (library.paths ?? []).map(libraryPathPrefix)),
    }

    if (config.sectionMusic && !scope.musicPathPrefixes.length && !config.sectionPhotos) {
      throw new Error('backups.plan.no_libraries')
    }

    this.run = {
      config,
      libraries,
      scope,
      rootKey: config.encrypted ? await this.loadRootKey() : null,
      snapshotAt: this.snapshotTimeOf(job),
      uploadBucket: await this.resolveUploadBucket(),
    }

    const { plannedBytes, plannedFiles } = await this.plan()

    await this.sessionClient.open(config.cloudBackupId, plannedBytes, plannedFiles)
  }

  async countWork(exclude: number[]): Promise<number> {
    if (!this.run) {
      return 0
    }

    return await this.workQuery(exclude).getCount()
  }

  async getWork(exclude: number[], batchSize: number): Promise<number[]> {
    /*
     * A stopped session is the end of the run. Reporting no work instead would let the job finish
     * as a success, so the refusal is raised here, where the queue turns it into the job's error.
     */
    const drainReason = this.sessionClient.drainReason
    if (drainReason) {
      throw new Error(drainReason)
    }

    const batch = await this.workQuery(exclude)
      .select('file.id')
      .take(batchSize)
      .getMany()

    return batch.map(({ id }) => id)
  }

  /**
   * Upload one file: hash it if that has not happened yet, encrypt it if the backup is end-to-end,
   * stream it to the gateway, and record that this backup now holds these bytes.
   */
  async executeTask(task: JobTask): Promise<JobTask> {
    await this.jobTaskRepository.update({ id: task.id }, {
      type: JobTaskType.UPLOAD_FILE,
      status: JobTaskStatus.RUNNING,
    } as Partial<JobTask>)

    try {
      const file = await this.fileRepository.findOne({ where: { id: Number(task.target) } })

      if (!file) {
        return await this._taskEnd(task, JobTaskStatus.ERRORED, {
          results: { message: 'backups.file.no_longer_indexed' },
        })
      }

      const sha256 = await this.fileHasherService.ensureContentHash(file)
      const { rootKey } = this.run

      const contentId = rootKey
        ? await deriveContentIdE2E(rootKey, sha256)
        : await deriveContentId(sha256)

      const plaintext = createReadStream(file.absolutePath)
      const source = rootKey
        ? encryptFile(await deriveFileKey(rootKey, Buffer.from(sha256, 'hex')), plaintext)
        : plaintext

      /*
       * Last in the pipeline, after encryption, because the limit is on what goes over the wire and
       * an encrypted file is bigger than the one on disk. With the limit off there is no transform
       * at all and the source reaches the session client exactly as it did before.
       */
      const { uploadBucket } = this.run
      const upload = uploadBucket ? throttleUpload(source, uploadBucket) : source

      await this.sessionClient.putBlob(
        contentId,
        upload as AsyncIterable<Uint8Array>,
        rootKey ? ciphertextLength(file.size) : file.size,
      )

      await this.writeRecord(file, contentId, sha256)

      return await this._taskEnd(task, JobTaskStatus.COMPLETED)
    } catch (error) {
      return await this._taskEnd(task, JobTaskStatus.ERRORED, {
        results: { message: describeError(error) },
      })
    }
  }

  /**
   * Close the run out: write the manifest that describes the whole backup, put it through the same
   * session the bytes went through, and commit the snapshot.
   */
  async finalizeRun(): Promise<void> {
    const { config, snapshotAt } = this.run

    const target = manifestPath(config.cloudBackupId, snapshotAt)
    const { bytes, sha256, fileCount, totalLogicalBytes } = await this.buildManifest()

    const retry = { attempts: FINALIZE_ATTEMPTS, delayMs: CloudBackupJobService.retryDelayMs }

    await retryOutbound(async () => await this.sessionClient.putManifest(target, bytes), retry)

    await retryOutbound(async (attempt) => {
      try {
        await this.sessionClient.commit({
          manifestPath: target,
          manifestSha256: sha256,
          bytesAdded: this.sessionClient.transferredBytes,
          fileCount,
          totalLogicalBytes,
        })
      } catch (error) {
        /*
         * The attempt whose answer was lost landed after all: the cloud ends a session exactly once,
         * so the snapshot it was committing exists and there is nothing left to do.
         */
        if (attempt > 1 && error instanceof BackupSessionRefusedError && error.reason === 'session_ended') {
          return
        }

        throw error
      }
    }, retry)

    await this.backupConfigRepository.update({ id: config.id }, {
      lastRunAt: snapshotAt,
      lastSnapshotAt: snapshotAt,
    } as Partial<BackupConfig>)
  }

  async _taskEnd(task: JobTask, status: JobTaskStatus, other: Partial<JobTask> = {}): Promise<JobTask> {
    await this.jobTaskRepository.update({ id: task.id }, {
      status,
      completedAt: new Date(),
      ...other,
    })

    return await this.jobTaskRepository.findOne({ where: { id: task.id } })
  }

  private workQuery(exclude: number[]) {
    return applyBackupWorkPredicate(this.fileRepository.createQueryBuilder('file'), this.run.scope, exclude)
  }

  private async loadConfig(job: Job): Promise<BackupConfig> {
    const backupConfigId = (job.parameters as { backupConfigId?: string })?.backupConfigId

    if (!backupConfigId) {
      throw new Error('backups.plan.no_config')
    }

    const config = await this.backupConfigRepository.findOne({ where: { backupConfigId } })

    if (!config) {
      throw new Error('backups.plan.no_config')
    }

    if (!config.cloudBackupId) {
      throw new Error('backups.plan.not_registered')
    }

    return config
  }

  /**
   * A library that has been deleted since the backup was configured is dropped rather than treated
   * as a failure — the rest of the selection is still a backup worth running.
   */
  private async resolveLibraries(config: BackupConfig): Promise<Library[]> {
    const libraryIds = config.libraryIds ?? []

    if (!libraryIds.length) {
      return []
    }

    return await this.libraryService.getLibraries(libraryIds)
  }

  /**
   * The snapshot's timestamp, and so its manifest's name. Taking it from the job rather than the
   * clock means a run that is resumed after a crash writes the snapshot it was started for.
   */
  private snapshotTimeOf(job: Job): Date {
    const declared = (job.parameters as { snapshotTs?: string })?.snapshotTs
    const parsed = declared ? new Date(declared) : null

    return parsed && !Number.isNaN(parsed.getTime()) ? parsed : new Date()
  }

  /**
   * The upload allowance this run answers to, read once at the start of the run. A limit changed
   * mid-run applies to the next one; a run that is already in flight keeps the rate it opened with.
   */
  private async resolveUploadBucket(): Promise<TokenBucket | null> {
    const enabled = await this.settingsService.get(CardinalApp.ADMIN, 'enable_backup_upload_limit')
    const configured = await this.settingsService.get(CardinalApp.ADMIN, 'backup_upload_limit_mb_per_second')
    const bytesPerSecond = resolveUploadLimit(enabled, configured)

    return bytesPerSecond ? new TokenBucket(bytesPerSecond) : null
  }

  private async loadRootKey(): Promise<Uint8Array> {
    const stored = await this.databaseService.getOption(OPTIONS.BACKUP_DATA_ROOT_KEY.name)

    if (!stored) {
      throw new Error('backups.plan.no_root_key')
    }

    return new Uint8Array(Buffer.from(String(stored), 'base64'))
  }

  /**
   * Walks the run's candidates once: hashes whatever has never been hashed and totals what the
   * session has to be sized for. Encrypted backups are planned in ciphertext bytes, which is what
   * the gateway will actually count.
   */
  private async plan(): Promise<{ plannedBytes: number, plannedFiles: number }> {
    let plannedBytes = 0
    let plannedFiles = 0
    let cursor = 0

    for (;;) {
      const page = await this.workQuery([])
        .andWhere('file.id > :cursor', { cursor })
        .orderBy('file.id', 'ASC')
        .take(PLAN_PAGE_SIZE)
        .getMany()

      if (!page.length) {
        break
      }

      cursor = page[page.length - 1].id

      for (const file of page) {
        try {
          await this.fileHasherService.ensureContentHash(file)
        } catch {
          // A file that cannot be read is left for its own task to fail on and report
        }

        plannedBytes += plannedTransferBytes([file.size], !!this.run.rootKey)
        plannedFiles++
      }
    }

    return { plannedBytes, plannedFiles }
  }

  private async writeRecord(file: File, contentId: string, contentHash: string): Promise<void> {
    const existing = await this.backupRecordRepository.findOne({
      where: { backupConfigId: this.run.config.backupConfigId, fileId: file.id },
    })

    await this.backupRecordRepository.save({
      ...(existing ? { id: existing.id } : {}),
      backupConfigId: this.run.config.backupConfigId,
      fileId: file.id,
      contentId,
      contentHash,
      size: file.size,
      mtime: file.mtime,
      uploadedAt: new Date(),
    } as Partial<BackupRecord>)
  }

  /**
   * The manifest is compressed as it is generated, and hashed as it compresses, so the bytes are
   * only ever held once — the commit has to declare a digest of exactly what was stored.
   */
  private async buildManifest(): Promise<{
    bytes: Buffer, sha256: string, fileCount: number, totalLogicalBytes: number,
  }> {
    const { config, libraries } = this.run

    let fileCount = 0
    let totalLogicalBytes = 0

    const counted = async function *(source: AsyncGenerator<ManifestEntry>): AsyncGenerator<ManifestEntry> {
      for await (const entry of source) {
        fileCount++
        totalLogicalBytes += entry.size
        yield entry
      }
    }

    const header = {
      v: MANIFEST_FORMAT_VERSION,
      backupId: config.cloudBackupId,
      createdAt: this.run.snapshotAt.toISOString(),
    }

    const digest = createHash('sha256')
    const pieces: Buffer[] = []

    for await (const piece of writeManifest(header, counted(this.manifestBuilder.entries(config.backupConfigId, libraries)))) {
      const chunk = Buffer.from(piece)
      digest.update(chunk)
      pieces.push(chunk)
    }

    return {
      bytes: Buffer.concat(pieces),
      sha256: digest.digest('hex'),
      fileCount,
      totalLogicalBytes,
    }
  }
}
