import { Entity, Column, Index } from 'typeorm'

import { BaseEntity } from '../../../entities/base.entity'

/**
 * One file a restore still has to fetch, staged when the run parses its snapshot's manifest.
 *
 * A restore's work comes from a blob in the cloud rather than from indexed rows, but the queue
 * hands out numeric targets and excludes failed ones by number. Writing the manifest's remainder
 * down as rows gives the run a work source shaped like every other job's — and gives a run that a
 * crash interrupted something to resume from, since each item is verify-then-write and can be
 * executed again without consequence.
 */
@Entity()
@Index(['jobId', 'completed'])
export class RestoreItem extends BaseEntity {
  // The Job.jobId of the run that staged this item, not the row id: scratch belongs to one run
  @Index()
  @Column()
  jobId: string

  @Index()
  @Column()
  backupConfigId: string

  @Column()
  contentId: string

  @Column({ type: 'varchar', length: 64 })
  sha256: string

  @Column()
  size: number

  // Epoch milliseconds, as the manifest carries it. Zero means the source never knew one.
  @Column({ type: 'bigint', default: 0 })
  mtime: number

  @Column()
  relativePath: string

  @Column()
  section: string

  @Column({ nullable: true })
  libraryId?: string

  @Column({ nullable: true })
  libraryName?: string

  @Column({ default: false })
  completed: boolean
}
