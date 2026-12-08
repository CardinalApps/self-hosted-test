import { Transform } from 'class-transformer'
import { IsString } from 'class-validator'

import { toString } from '../../../../utils/transformers'

export class UserTokensParamsDto {
  @Transform(toString)
  @IsString()
  id: string
}

export class UserTokenParamsDto extends UserTokensParamsDto {
  @Transform(toString)
  @IsString()
  tokenId: string
}
