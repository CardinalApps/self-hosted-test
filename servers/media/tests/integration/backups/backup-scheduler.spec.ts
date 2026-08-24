import { getRepositoryToken } from '@nestjs/typeorm'
import { Repository } from 'typeorm'

import { createTestApp, destroyTestApp, TestApp } from '../../helpers/create-app'
import { BackupConfig } from '../../../src/modules/backup/entities/backup-config.entity'
import { BackupSchedulerService } from '../../../src/modules/backup/backup-scheduler.service'
import { Job } from '../../../src/modules/job/job.entity'
import { JobStatus, JobType } from '../../../src/modules/job/enums'

let testApp: TestApp
let configRepository: Repository<BackupConfig>
let jobRepository: Repository<Job>
let scheduler: BackupSchedulerService

function backupJobs(): Promise<Job[]> {
  return jobRepository.find({ where: { type: JobType.CLOUD_BACKUP } })
}

async function makeDueConfig(name: string): Promise<BackupConfig> {
  return await configRepository.save({
    name,
    scheduleEvery: 1,
    scheduleUnit: 'day',
    scheduleAnchorAt: new Date(),
    libraryIds: [],
    enabled: true,
  })
}

beforeAll(async () => {
  testApp = await createTestApp()

  configRepository = testApp.moduleRef.get(getRepositoryToken(BackupConfig))
  jobRepository = testApp.moduleRef.get(getRepositoryToken(Job))
  scheduler = testApp.moduleRef.get(BackupSchedulerService)
}, 90000)

afterAll(async () => {
  await destroyTestApp(testApp)
})

afterEach(async () => {
  await jobRepository.delete({ type: JobType.CLOUD_BACKUP })
  await configRepository.clear()
})

describe('the backup scheduler', () => {
  it('queues one backup job for a due backup', async () => {
    const config = await makeDueConfig('Due backup')

    await scheduler.checkSchedules()

    const jobs = await backupJobs()

    expect(jobs).toHaveLength(1)
    expect(jobs[0].status).toBe(JobStatus.IN_QUEUE)
    expect(jobs[0].parameters).toEqual({ backupConfigId: config.backupConfigId })

    /*
     * Retired before the dispatcher can reach it: the worker that runs a backup is not part of
     * this change, and an unrunnable row would only fail at worker resolution.
     */
    await jobRepository.update({ id: jobs[0].id }, { status: JobStatus.COMPLETED })

    const scheduled = await configRepository.findOneBy({ id: config.id })

    expect(scheduled!.lastRunAt).toBeTruthy()
    expect(scheduled!.nextRunAt!.getTime()).toBeGreaterThan(Date.now())
  })

  it('does not queue a second job while a run for that backup is live', async () => {
    const config = await makeDueConfig('Busy backup')

    await jobRepository.save({
      type: JobType.CLOUD_BACKUP,
      status: JobStatus.RUNNING,
      parameters: { backupConfigId: config.backupConfigId },
    })

    await scheduler.checkSchedules()

    const jobs = await backupJobs()

    expect(jobs).toHaveLength(1)
    expect(jobs[0].status).toBe(JobStatus.RUNNING)

    const untouched = await configRepository.findOneBy({ id: config.id })

    expect(untouched!.lastRunAt).toBeFalsy()
  })

  it('matches the live run by backup, not across backups', async () => {
    const busy = await makeDueConfig('Backup with a run')
    const idle = await makeDueConfig('Backup without a run')

    await jobRepository.save({
      type: JobType.CLOUD_BACKUP,
      status: JobStatus.RUNNING,
      parameters: { backupConfigId: busy.backupConfigId },
    })

    await scheduler.checkSchedules()

    const jobs = await backupJobs()
    const queued = jobs.filter((job) => job.status === JobStatus.IN_QUEUE)

    expect(queued).toHaveLength(1)
    expect(queued[0].parameters).toEqual({ backupConfigId: idle.backupConfigId })

    await jobRepository.update({ id: queued[0].id }, { status: JobStatus.COMPLETED })
  })

  it('does not queue anything for a disabled backup', async () => {
    const config = await makeDueConfig('Disabled backup')
    await configRepository.update({ id: config.id }, { enabled: false })

    await scheduler.checkSchedules()

    expect(await backupJobs()).toHaveLength(0)
  })
})
