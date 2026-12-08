import { Entity, Column, Index } from 'typeorm'

import { BaseEntity } from '../../../entities/base.entity'

/**
 * What a backup has already uploaded, and the cursor the next run plans against: a file with no
 * record, or one whose size or mtime disagrees with its record, is work.
 */
@Entity()
@Index(['backupConfigId', 'fileId'], { unique: true })
export class BackupRecord extends BaseEntity {
  @Index()
  @Column()
  backupConfigId: string

  // The numeric `File.id`, not the `File.fileId` string: a run plans against the file rows it
  // selects, and keying on the row id is what lets a record be joined to them directly.
  @Column()
  fileId: number

  @Column()
  contentId: string

  @Column({ type: 'varchar', length: 64 })
  contentHash: string

  @Column()
  size: number

  @Column({ nullable: true })
  mtime?: Date

  @Column()
  uploadedAt: Date
}
