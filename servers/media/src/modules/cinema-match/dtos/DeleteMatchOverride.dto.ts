import { IsUUID } from 'class-validator'

export class DeleteMatchOverrideDto {
  @IsUUID()
  matchOverrideId: string
}
