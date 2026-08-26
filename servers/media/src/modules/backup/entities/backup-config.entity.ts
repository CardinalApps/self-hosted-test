import { Entity, Column } from 'typeorm'

import { UuidColumn } from '../../../decorators/UuidColumn.decorator'
import { BaseEntity } from '../../../entities/base.entity'

import { BackupTarget, ScheduleUnit, StorageClass } from '../types'

@Entity()
export class BackupConfig extends BaseEntity {
  @UuidColumn({ unique: true })
  backupConfigId: string

  @Column()
  name: string

  @Column({ type: 'text', default: 'cardinal' })
  target: BackupTarget

  @Column({ default: 1 })
  scheduleEvery: number

  @Column({ type: 'text', default: 'day' })
  scheduleUnit: ScheduleUnit

  // Fixes the schedule's phase: "every week" configured on a Sunday evening keeps running Sunday
  // evenings, rather than drifting to whenever the previous run happened to finish.
  @Column()
  scheduleAnchorAt: Date

  // "HH:MM" overriding the anchor's time of day. Null means the anchor's own time, and it stays
  // null for hourly schedules, which have no one time to run at.
  @Column({ nullable: true })
  scheduleTimeOfDay?: string

  @Column({
    nullable: true,
    type: 'varchar',
    transformer: {
      from: (val) => (val ? JSON.parse(val) : []),
      to: (val) => JSON.stringify(val ?? []),
    },
  })
  libraryIds: string[]

  // Domain kill-switches over the selected libraries. Two columns rather than one JSON blob so the
  // backup run's work predicate can filter on them in SQL on both databases.
  @Column({ default: false })
  sectionMusic: boolean

  @Column({ default: false })
  sectionPhotos: boolean

  @Column({ default: false })
  encrypted: boolean

  // Immutable after creation: the class decides where the bytes physically live, and moving an
  // existing backup between classes is a migration, not a setting.
  @Column({ type: 'text', default: 'standard' })
  storageClass: StorageClass

  @Column({ default: true })
  enabled: boolean

  // Whether a run that came due while the server was off still happens once it comes back up.
  @Column({ default: true })
  catchUpMissedRuns: boolean

  @Column({ nullable: true })
  lastRunAt?: Date

  // Null while nothing is owed: a backup that has never run, or one whose schedule is switched off.
  @Column({ nullable: true })
  nextRunAt?: Date | null

  @Column({ nullable: true })
  lastSnapshotAt?: Date

  // The backup service's ID for this backup. Null only for a row written before registration
  // succeeded, which setup avoids by registering first.
  @Column({ nullable: true })
  cloudBackupId?: string
}
