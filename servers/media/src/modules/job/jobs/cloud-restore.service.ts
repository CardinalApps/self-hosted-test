import { createHash } from 'crypto'
import { createWriteStream, promises as fsp } from 'fs'
import * as path from 'path'
import { pipeline } from 'stream/promises'
import { Injectable, Logger, Scope } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { In, Repository } from 'typeorm'
import {
  ManifestEntry,
  blobPath,
  decryptFile,
  deriveFileKey,
  openManifest,
  unwrapRootKey,
} from '@cardinalapps/backups'

import { Job } from '../job.entity'
import { JobTask } from '../job-task.entity'
import { JobStatus, JobTaskStatus, JobTaskType } from '../enums'
import { JobProcessor } from '../types'

import { File } from '../../indexing/entities/file.entity'
import { FileHasherService } from '../../indexing/file-hasher.service'
import { IndexingService } from '../../indexing/indexing.service'
import { RunType } from '../../indexing/enums'
import { Library } from '../../library/library.entity'
import { LibraryService } from '../../library/library.service'
import { User } from '../../user/user.entity'
import { UserService } from '../../user/user.service'
import { DatabaseService } from '../../database/database.service'
import { OPTIONS } from '../../../utils/options'
import { MediaDirsType, MediaType } from '../../../utils/media'
import { getMediaDirs } from '../../../utils/env'

import { BackupConfig } from '../../backup/entities/backup-config.entity'
import { RestoreItem } from '../../backup/entities/restore-item.entity'
import { BackupSessionClient } from '../../backup/backup-session.client'
import { RestorePassphraseStore } from '../../backup/restore-passphrase.store'
import { libraryNameForEntry, resolveRestoreTarget, sectionMediaDir } from '../../backup/restore-placement'

// How many manifest entries are held at once while the snapshot is being diffed against this server
const STAGE_BATCH_SIZE = 500

// A run in one of these has not finished with its staged rows yet
const ACTIVE_JOB_STATUSES = [
  JobStatus.DRAFT,
  JobStatus.PREPARING,
  JobStatus.IN_QUEUE,
  JobStatus.RUNNING,
  JobStatus.PAUSED,
]

type RunState = {
  jobId: string,
  config: BackupConfig,
  // Present only for an end-to-end encrypted backup; held for the run and never written anywhere
  rootKey: Uint8Array | null,
  mediaDirs: MediaDirsType,
}

type TargetState = 'absent' | 'identical' | 'conflict'

/**
 * The cloud_restore job: open a read session over one snapshot, stage everything in its manifest
 * that this server does not already hold, then fetch, verify and place those files.
 *
 * The diff is by content rather than by path, so a file that was moved or renamed since the backup
 * is not downloaded again. Every task is verify-then-write, which is what lets a run that was
 * interrupted — by a crash or by a ceiling — carry on from the rows it already staged.
 */
@Injectable({ scope: Scope.TRANSIENT })
export class CloudRestoreJobService implements JobProcessor {
  constructor(
    @InjectRepository(JobTask)
    private readonly jobTaskRepository: Repository<JobTask>,
    @InjectRepository(Job)
    private readonly jobRepository: Repository<Job>,
    @InjectRepository(File)
    private readonly fileRepository: Repository<File>,
    @InjectRepository(Library)
    private readonly libraryRepository: Repository<Library>,
    @InjectRepository(BackupConfig)
    private readonly backupConfigRepository: Repository<BackupConfig>,
    @InjectRepository(RestoreItem)
    private readonly restoreItemRepository: Repository<RestoreItem>,
    private readonly libraryService: LibraryService,
    private readonly userService: UserService,
    private readonly indexingService: IndexingService,
    private readonly fileHasherService: FileHasherService,
    private readonly databaseService: DatabaseService,
    private readonly sessionClient: BackupSessionClient,
    private readonly passphraseStore: RestorePassphraseStore,
  ) {}

  private run: RunState | null = null

  // One claim per library name for the whole run, so concurrent tasks cannot create the same
  // library twice between one's lookup and its insert
  private readonly libraryClaims = new Map<string, Promise<Library | null>>()

  /**
   * Everything that has to be true before the first byte moves: the cloud has issued a read
   * session, the key that opens the snapshot is in hand, and the manifest has been diffed against
   * what this server already holds.
   */
  async cloudNegotiate(job: Job): Promise<void> {
    const config = await this.loadConfig(job)
    const snapshotId = (job.parameters as { snapshotId?: string })?.snapshotId

    if (!snapshotId) {
      throw new Error('backups.restore.no_snapshot')
    }

    /*
     * Read before anything can fail: the store hands a passphrase over once, and a run that threw
     * on its way to the unwrap would otherwise leave one behind for whatever ran next.
     */
    const passphrase = this.passphraseStore.take(job.jobId)

    const session = await this.sessionClient.openRestore(config.cloudBackupId, snapshotId)

    this.run = {
      jobId: job.jobId,
      config,
      rootKey: null,
      mediaDirs: getMediaDirs(),
    }

    this.run.rootKey = await this.resolveRootKey(session.wrappedKey, passphrase)

    await this.dropFinishedScratch(config.backupConfigId, job.jobId)
    await this.stage(session.manifestPath)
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
      .select('item.id')
      .take(batchSize)
      .getMany()

    return batch.map(({ id }) => id)
  }

  /**
   * Restore one file: fetch its blob, decrypt it when the backup is end to end, prove it is the
   * bytes the manifest describes, and only then put it on disk.
   */
  async executeTask(task: JobTask): Promise<JobTask> {
    await this.jobTaskRepository.update({ id: task.id }, {
      type: JobTaskType.RESTORE_FILE,
      status: JobTaskStatus.RUNNING,
    } as Partial<JobTask>)

    try {
      const item = await this.restoreItemRepository.findOne({ where: { id: Number(task.target) } })

      if (!item) {
        return await this._taskEnd(task, JobTaskStatus.ERRORED, {
          results: { message: 'backups.restore.item_not_staged' },
        })
      }

      const mediaDir = sectionMediaDir(item.section, this.run.mediaDirs)

      if (!mediaDir) {
        return await this._taskEnd(task, JobTaskStatus.ERRORED, {
          results: { message: 'backups.restore.no_media_dir' },
        })
      }

      const target = resolveRestoreTarget(mediaDir, item.relativePath)
      const state = await this.inspectTarget(target, item.sha256)

      if (state === 'conflict') {
        return await this._taskEnd(task, JobTaskStatus.ERRORED, {
          results: { message: 'backups.restore.path_conflict' },
        })
      }

      if (state === 'absent') {
        await this.fetchAndPlace(item, target)
      }

      await this.claimLibrary(item, mediaDir)
      await this.restoreItemRepository.update({ id: item.id }, { completed: true } as Partial<RestoreItem>)

      return await this._taskEnd(task, JobTaskStatus.COMPLETED)
    } catch (error) {
      return await this._taskEnd(task, JobTaskStatus.ERRORED, {
        results: { message: error.message },
      })
    }
  }

  /**
   * Close the run out: hand the restored sections to the indexer so the files become rows, and
   * drop the scratch this run planned from. Scratch of a run that ended badly is left where it is,
   * because it is what a retry continues from.
   */
  async finalizeRun(): Promise<void> {
    const sections = await this.restoredSections()

    await this.startIndexing(sections)

    await this.restoreItemRepository.delete({ jobId: this.run.jobId })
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
    const qb = this.restoreItemRepository.createQueryBuilder('item')
      .where('item.jobId = :jobId', { jobId: this.run.jobId })
      .andWhere('item.completed = :completed', { completed: false })

    if (exclude.length) {
      qb.andWhere('item.id NOT IN (:...exclude)', { exclude })
    }

    return qb.orderBy('item.id', 'ASC')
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
   * The key every file in an encrypted snapshot is sealed under. The instance that wrote the
   * backup still has it; a fresh one has only the passphrase the restore was started with, which
   * opens the wrapped blob the session came with.
   *
   * A wrong passphrase has to fail here, before a single blob is paid for.
   */
  private async resolveRootKey(wrappedKey: string | null, passphrase?: string): Promise<Uint8Array | null> {
    if (!wrappedKey) {
      return null
    }

    const stored = await this.databaseService.getOption(OPTIONS.BACKUP_DATA_ROOT_KEY.name)

    if (stored) {
      return new Uint8Array(Buffer.from(String(stored), 'base64'))
    }

    if (!passphrase) {
      throw new Error('backups.restore.key_passphrase_required')
    }

    try {
      // The blob carries the parameters it was derived under, so the passphrase is all it needs
      return await unwrapRootKey(new Uint8Array(Buffer.from(wrappedKey, 'base64')), passphrase)
    } catch {
      // The library's own message is safe, but nothing derived from the attempt travels any further
      throw new Error('backups.restore.key_unwrap_failed')
    }
  }

  /**
   * Reads the snapshot's manifest and writes down what is missing here. The manifest is parsed as
   * it arrives, and compared in batches, so a snapshot of any size costs the same memory.
   */
  private async stage(manifestPath: string): Promise<void> {
    const reader = await openManifest(this.sessionClient.getObject(manifestPath))
    const staged = await this.stagedKeys()

    let batch: ManifestEntry[] = []

    for await (const entry of reader.entries) {
      batch.push(entry)

      if (batch.length >= STAGE_BATCH_SIZE) {
        await this.stageBatch(batch, staged)
        batch = []
      }
    }

    if (batch.length) {
      await this.stageBatch(batch, staged)
    }
  }

  private async stageBatch(entries: ManifestEntry[], staged: Set<string>): Promise<void> {
    const hashes = [...new Set(entries.map((entry) => entry.sha256))]

    const held = await this.fileRepository.find({
      where: { contentHash: In(hashes) },
      select: { id: true, contentHash: true },
    })

    const holds = new Set(held.map((file) => file.contentHash))
    const rows: Partial<RestoreItem>[] = []

    for (const entry of entries) {
      const key = stagedKey(entry.contentId, entry.path)

      // A file this server holds under any name is not work; a row this run already wrote is not either
      if (holds.has(entry.sha256) || staged.has(key)) {
        continue
      }

      staged.add(key)

      rows.push({
        jobId: this.run.jobId,
        backupConfigId: this.run.config.backupConfigId,
        contentId: entry.contentId,
        sha256: entry.sha256,
        size: entry.size,
        mtime: entry.mtime,
        relativePath: entry.path,
        section: entry.section,
        libraryId: entry.libraryId ?? null,
        libraryName: entry.libraryName ?? null,
        completed: false,
      })
    }

    if (rows.length) {
      await this.restoreItemRepository.save(rows)
    }
  }

  // What this run has already staged, including from an earlier attempt it is resuming
  private async stagedKeys(): Promise<Set<string>> {
    const rows = await this.restoreItemRepository.find({
      where: { jobId: this.run.jobId },
      select: { id: true, contentId: true, relativePath: true },
    })

    return new Set(rows.map((row) => stagedKey(row.contentId, row.relativePath)))
  }

  /**
   * Clears the scratch of earlier restores of this backup that will never be resumed. A run that
   * failed keeps its rows so a retry can continue from them; once its job is no longer going
   * anywhere, the next run is what cleans up after it.
   */
  private async dropFinishedScratch(backupConfigId: string, jobId: string): Promise<void> {
    const rows = await this.restoreItemRepository
      .createQueryBuilder('item')
      .select('item.jobId', 'jobId')
      .distinct(true)
      .where('item.backupConfigId = :backupConfigId', { backupConfigId })
      .getRawMany<{ jobId: string }>()

    const others = rows.map((row) => row.jobId).filter((id) => id !== jobId)

    if (!others.length) {
      return
    }

    const jobs = await this.jobRepository.find({ where: { jobId: In(others) } })
    const unfinished = new Set(
      jobs.filter((job) => ACTIVE_JOB_STATUSES.includes(job.status)).map((job) => job.jobId),
    )

    const finished = others.filter((id) => !unfinished.has(id))

    if (finished.length) {
      await this.restoreItemRepository.delete({ jobId: In(finished) })
    }
  }

  /**
   * Whether the file this item describes is already where it belongs. Matching bytes mean the work
   * is done — a run that placed the file and then died is resumed rather than repeated. Different
   * bytes at the same path are a genuine conflict, and a restore never destroys local data.
   */
  private async inspectTarget(target: string, sha256: string): Promise<TargetState> {
    try {
      await fsp.stat(target)
    } catch {
      return 'absent'
    }

    return await this.fileHasherService.hashFile(target) === sha256 ? 'identical' : 'conflict'
  }

  private async fetchAndPlace(item: RestoreItem, target: string): Promise<void> {
    const temporary = `${target}.${item.id}.cardinal-restore`

    await fsp.mkdir(path.dirname(target), { recursive: true })

    try {
      const digest = createHash('sha256')
      const source = this.sessionClient.getObject(blobPath(item.contentId))

      const plaintext = this.run.rootKey
        ? decryptFile(await deriveFileKey(this.run.rootKey, Buffer.from(item.sha256, 'hex')), source)
        : source

      await pipeline(
        (async function *() {
          for await (const chunk of plaintext) {
            digest.update(chunk)
            yield chunk
          }
        })(),
        createWriteStream(temporary),
      )

      // Every restored file is re-verified against the manifest before it is allowed on disk
      if (digest.digest('hex') !== item.sha256) {
        throw new Error('backups.restore.hash_mismatch')
      }

      await fsp.rename(temporary, target)
    } catch (error) {
      await fsp.rm(temporary, { force: true })
      throw error
    }

    const mtime = Number(item.mtime)

    if (mtime > 0) {
      const stamp = new Date(mtime)
      await fsp.utimes(target, stamp, stamp)
    }
  }

  /**
   * Puts a restored music file's library back, by name: an existing library with that name is the
   * one it belonged to, and an unknown name becomes a new library over the section's directory.
   */
  private async claimLibrary(item: RestoreItem, mediaDir: string): Promise<void> {
    const name = libraryNameForEntry({ section: item.section, libraryName: item.libraryName ?? null })

    if (!name) {
      return
    }

    if (!this.libraryClaims.has(name)) {
      this.libraryClaims.set(name, this.resolveLibrary(name, mediaDir))
    }

    await this.libraryClaims.get(name)
  }

  private async resolveLibrary(name: string, mediaDir: string): Promise<Library | null> {
    const existing = await this.libraryRepository.findOne({ where: { name } })

    if (existing) {
      return existing
    }

    const user = await this.owner()

    if (!user) {
      return null
    }

    return await this.libraryService.createLibrary(name, user, [mediaDir])
  }

  private async owner(): Promise<User | null> {
    return await this.userService.getServerOwner() ?? await this.userService.getGuestAccount()
  }

  private async restoredSections(): Promise<string[]> {
    const rows = await this.restoreItemRepository
      .createQueryBuilder('item')
      .select('item.section', 'section')
      .distinct(true)
      .where('item.jobId = :jobId', { jobId: this.run.jobId })
      .getRawMany<{ section: string }>()

    return rows.map((row) => row.section)
  }

  /**
   * Restored files are bytes on disk that nothing has a row for yet, so the run hands them to the
   * indexer. Only the sections it restored into are walked.
   */
  private async startIndexing(sections: string[]): Promise<void> {
    if (!sections.length) {
      return
    }

    const user = await this.owner()

    if (!user) {
      return
    }

    try {
      await this.indexingService.start({
        user,
        runType: RunType.FULL,
        mediaTypes: {
          [MediaType.MUSIC]: sections.includes('music'),
          [MediaType.PHOTOS]: sections.includes('photos'),
          [MediaType.MOVIES]: false,
          [MediaType.TV]: false,
        },
      })
    } catch (error) {
      // A pass that is already running will walk the restored files anyway, and a restore that
      // could not start one has still restored everything it was asked to
      Logger.warn(`Could not index the restored files: ${error?.message}`, 'Backups')
    }
  }
}

function stagedKey(contentId: string, relativePath: string): string {
  return `${contentId}|${relativePath}`
}
