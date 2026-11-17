import { Transform } from 'class-transformer'
import { IsUUID } from 'class-validator'

import { toString } from '../../../utils/transformers'

export class DeleteInvitationDto {
  @Transform(toString)
  @IsUUID()
  id: string
}
