import { IsObject, IsOptional, IsString } from 'class-validator'

import { JobType } from '../enums'

export class CreateJobDto  {
  @IsString()
  type: JobType

  // What the job needs to know beyond its type, e.g. which backup a run belongs to.
  @IsOptional()
  @IsObject()
  parameters?: Record<string, unknown>
}
