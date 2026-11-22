import { ApiProperty, getSchemaPath } from '@nestjs/swagger'

import { MediaType } from '../../../utils/media'

export class MediaRootDto {
  @ApiProperty({ enum: MediaType, example: MediaType.MOVIES })
  rootDir: MediaType

  @ApiProperty({ example: 'movies' })
  name: string

  @ApiProperty({ description: 'Absolute path of the root on the Media Server.', example: '/movies' })
  path: string
}

export class DirectoryEntryDto {
  @ApiProperty({ example: 'open' })
  name: string

  @ApiProperty({ description: 'Absolute path on the Media Server. Send it back as `path` to list this folder.', example: '/movies/open' })
  path: string

  @ApiProperty({ enum: ['directory', 'file'] })
  type: 'directory' | 'file'
}

export class EmptyDirectoryNodeDto {
  @ApiProperty({ enum: ['emptyNode'], description: 'Stands in for the children of an empty folder.' })
  type: 'emptyNode'
}

export class DirectoryListingDto extends DirectoryEntryDto {
  @ApiProperty({
    type: 'array',
    items: { oneOf: [{ $ref: getSchemaPath(DirectoryEntryDto) }, { $ref: getSchemaPath(EmptyDirectoryNodeDto) }] },
    description: 'The immediate children, folders first. Children are not listed into.',
  })
  children: Array<DirectoryEntryDto | EmptyDirectoryNodeDto>
}
