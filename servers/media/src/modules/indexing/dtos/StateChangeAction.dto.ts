import { Transform } from 'class-transformer'
import { IsString } from 'class-validator'

import { StateChangeAction } from '../enums'

export class StateChangeActionDto {
  /* Deliberately validated as a plain string, not @IsEnum: an unrecognized action is a
     conflict with the indexer's state, which the service answers with a 409 rather than
     the 400 a validation failure would produce. */
  @Transform(({ value }) => String(value))
  @IsString()
  action: StateChangeAction
}
