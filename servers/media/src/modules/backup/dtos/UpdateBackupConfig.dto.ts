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
  SCHEDULE_EVERY_MAX,
  SCHEDULE_EVERY_MIN,
  SCHEDULE_UNITS,
  STORAGE_CLASSES,
  ScheduleUnit,
  StorageClass,
} from '../types'
import { TIME_OF_DAY_PATTERN } from './CreateBackupConfig.dto'

export class UpdateBackupConfigDto {
  @IsOptional()
  @IsString()
  name?: string

  @IsOptional()
  @IsInt()
  @Min(SCHEDULE_EVERY_MIN)
  @Max(SCHEDULE_EVERY_MAX)
  scheduleEvery?: number

  @IsOptional()
  @IsIn(SCHEDULE_UNITS as unknown as string[])
  scheduleUnit?: ScheduleUnit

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
  enabled?: boolean

  /*
   * Declared only so they can be refused. The validation pipe strips undeclared properties without
   * a word, which would turn "you cannot change this" into a silent no-op the caller reads as
   * success.
   */
  @IsOptional()
  @IsIn(STORAGE_CLASSES as unknown as string[])
  storageClass?: StorageClass

  @IsOptional()
  @IsBoolean()
  encrypted?: boolean
}
