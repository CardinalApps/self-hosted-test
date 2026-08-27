import { IsISO8601, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator'

const MAX_LABEL_LENGTH = 100

export class CreatePersonalAccessTokenDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(MAX_LABEL_LENGTH)
  label: string

  @IsOptional()
  @IsISO8601()
  expiresAt?: string
}
