import { IsIn, IsOptional } from 'class-validator'

// A TS enum rather than a string-literal union, which the swagger plugin cannot document
export enum ReleaseCoverSize {
  SMALL_NOCROP = 'small_nocrop',
  MEDIUM_NOCROP = 'medium_nocrop',
}

export class GetMusicReleaseCover {
  @IsOptional()
  @IsIn(Object.values(ReleaseCoverSize))
  size?: ReleaseCoverSize = ReleaseCoverSize.SMALL_NOCROP
}
