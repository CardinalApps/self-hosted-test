import { Transform } from 'class-transformer'
import { IsString, IsBoolean, IsOptional, IsEnum } from 'class-validator'

import { MediaType } from '../../../utils/media'
import { toBoolean } from '../../../utils/transformers'

export class ListDirectoryDto {
  /**
   * The media root to list inside. GET /ls/roots lists the ones this server has.
   */
  @IsEnum(MediaType)
  rootDir: MediaType

  /**
   * The folder to list, relative to the root or absolute inside it. Defaults to the root.
   */
  @Transform(({ value }) => String(value))
  @IsString()
  @IsOptional()
  path?: string

  /**
   * Remove file nodes from the list, leaving only directories.
   */
  @Transform(toBoolean)
  @IsBoolean()
  @IsOptional()
  removeFileNodes?: boolean = false

  /**
   * Adds "empty nodes" to the list to designate empty directories.
   */
  @Transform(toBoolean)
  @IsBoolean()
  @IsOptional()
  addEmptyNodes?: boolean = true
}
