import { Transform } from 'class-transformer'
import { IsBoolean } from 'class-validator'

import { toBoolean } from '../../../utils/transformers'

export class UpdateNotificationDto {
  @Transform(toBoolean)
  @IsBoolean()
  read: boolean
}
