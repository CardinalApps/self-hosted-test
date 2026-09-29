import { Injectable, Scope } from '@nestjs/common'
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm'
import { DataSource, Repository } from 'typeorm'

import { JobTask } from '../job-task.entity'

import { Video } from '../../video/video.entity'
import { VideoProbeService } from '../../video/video-probe.service'
import { replaceProbedTracks, videoColumnsFromProbe } from '../../video/video-probe-writer'
import { FFPROBE_PROBE_VERSION } from '../../video/providers/ffprobe-probe.provider'

import { JobTaskStatus, JobTaskType } from '../enums'
import { JobProcessor } from '../types'

/**
 * The video_probe job re-probes videos with ffprobe: every row the header readers wrote, and
 * every row an older version of the ffprobe provider wrote. Tags and artwork are left alone,
 * since both providers read them the same way; the technical columns, streams and chapters
 * are replaced.
 */
@Injectable({ scope: Scope.TRANSIENT })
export class VideoProbeJobService implements JobProcessor {
  constructor(
    @InjectDataSource()
    private dataSource: DataSource,
    @InjectRepository(JobTask)
    private jobTaskRepository: Repository<JobTask>,
    @InjectRepository(Video)
    private videoRepository: Repository<Video>,
    private readonly videoProbeService: VideoProbeService,
  ) {}

  // Soft-deleted files never surface, because the inner join carries the deleted_at filter
  private staleVideosQuery(exclude: number[]) {
    const qb = this.videoRepository
      .createQueryBuilder('video')
      .innerJoin('video.file', 'file')
      .where('(video.probeProvider != :provider OR video.probeVersion < :version)', {
        provider: 'ffprobe',
        version: FFPROBE_PROBE_VERSION,
      })

    if (exclude.length) {
      qb.andWhere('video.id NOT IN (:...exclude)', { exclude })
    }

    return qb
  }

  // Without ffprobe there is no work, so a job started by hand ends at once instead of failing every task
  private async ffprobeAvailable(): Promise<boolean> {
    return !!await this.videoProbeService.provider('ffprobe')?.isAvailable()
  }

  /**
   * Count the videos that still need an ffprobe probe.
   */
  async countWork(exclude: number[]): Promise<number> {
    if (!await this.ffprobeAvailable()) {
      return 0
    }

    return await this.staleVideosQuery(exclude).getCount()
  }

  /**
   * Get a batch of videos that still need an ffprobe probe.
   */
  async getWork(exclude: number[], batchSize: number): Promise<number[]> {
    if (!await this.ffprobeAvailable()) {
      return []
    }

    const batch = await this.staleVideosQuery(exclude)
      .select('video.id')
      .orderBy('video.id', 'ASC')
      .take(batchSize)
      .getMany()

    return batch.map(({ id }) => id)
  }

  /**
   * Re-probe one video.
   */
  async executeTask(task: JobTask): Promise<JobTask> {
    const videoId = Number(task.target)

    await this.jobTaskRepository.update({ id: task.id }, {
      type: JobTaskType.PROBE_VIDEO,
      status: JobTaskStatus.RUNNING,
    } as Partial<JobTask>)

    try {
      await this.reprobe(videoId)
    } catch (error) {
      return await this._taskEnd(task, JobTaskStatus.ERRORED, {
        results: {
          message: error.message,
        },
      })
    }

    return await this._taskEnd(task, JobTaskStatus.COMPLETED)
  }

  private async reprobe(videoId: number): Promise<void> {
    const video = await this.videoRepository.findOne({ where: { id: videoId }, relations: { file: true } })

    if (!video?.file) {
      throw new Error(`Video ${videoId} no longer has a file`)
    }

    if (!await this.ffprobeAvailable()) {
      throw new Error('ffprobe is not available')
    }

    const probe = await this.videoProbeService.provider('ffprobe').probe(video.file.absolutePath)

    await this.dataSource.transaction(async (manager) => {
      await manager.update(Video, { id: video.id }, videoColumnsFromProbe(probe))
      await replaceProbedTracks(manager, video, probe)
    })
  }

  /**
   * Write the status of the task after it's done.
   */
  async _taskEnd(task: JobTask, status: JobTaskStatus, other: Partial<JobTask> = {}): Promise<JobTask> {
    await this.jobTaskRepository.update({ id: task.id }, {
      status,
      ...other,
    })
    return await this.jobTaskRepository.findOne({ where: { id: task.id } })
  }
}
