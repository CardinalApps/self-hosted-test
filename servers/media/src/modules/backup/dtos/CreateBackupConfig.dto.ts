import {
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  Min,
} from 'class-validator'

import {
  BACKUP_TARGETS,
  BackupTarget,
  SCHEDULE_EVERY_MAX,
  SCHEDULE_EVERY_MIN,
  SCHEDULE_UNITS,
  STORAGE_CLASSES,
  ScheduleUnit,
  StorageClass,
} from '../types'

export const TIME_OF_DAY_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/

export class CreateBackupConfigDto {
  @IsString()
  name: string

  @IsOptional()
  @IsIn(BACKUP_TARGETS as unknown as string[])
  target?: BackupTarget

  @IsInt()
  @Min(SCHEDULE_EVERY_MIN)
  @Max(SCHEDULE_EVERY_MAX)
  scheduleEvery: number

  @IsIn(SCHEDULE_UNITS as unknown as string[])
  scheduleUnit: ScheduleUnit

  @IsOptional()
  @Matches(TIME_OF_DAY_PATTERN)
  scheduleTimeOfDay?: string

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  libraryIds?: string[]

  @IsOptional()
  @IsBoolean()
  sectionMusic?: boolean

  @IsOptional()
  @IsBoolean()
  sectionPhotos?: boolean

  @IsOptional()
  @IsBoolean()
  encrypted?: boolean

  // Never persisted and never logged: it derives the key-encryption key during setup and is
  // forgotten when the request ends.
  @IsOptional()
  @IsString()
  passphrase?: string

  @IsOptional()
  @IsIn(STORAGE_CLASSES as unknown as string[])
  storageClass?: StorageClass

  @IsOptional()
  @IsBoolean()
  enabled?: boolean
}
