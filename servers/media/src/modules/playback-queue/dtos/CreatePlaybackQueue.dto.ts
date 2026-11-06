import { IsArray, IsEnum, IsIn, IsOptional, IsString, ValidateIf } from 'class-validator'
import { Library } from '../../library/library.entity'
import { PlaybackQueueItem } from '../playback-queue-item.entity'

export enum QueueType {
  STATIC = 'static',
  DYNAMIC = 'dynamic',
}

export enum DynamicQueueType {
  TRUE_SHUFFLE = 'true_shuffle',
  HOUSE_MIX = 'house_mix',
  ENCORE = 'encore',
  UNDERTOW = 'undertow',
  FRESH_MUSIC = 'fresh_music',
  FRESH_RELEASE = 'fresh_release',
}

export enum QueueSeedMediaType {
  MUSIC_RELEASE = 'music_release',
  MUSIC_ARTIST = 'music_artist',
}

export class CreatePlaybackQueueDto {
  @IsEnum(QueueType)
  type: QueueType

  @ValidateIf((dto) => dto.type === QueueType.DYNAMIC || dto.dynamicType !== undefined)
  @IsEnum(DynamicQueueType)
  dynamicType?: DynamicQueueType

  @IsIn(['music_release', 'music_artist'])
  @IsOptional()
  seedMediaType?: QueueSeedMediaType

  @IsString()
  @IsOptional()
  seedMediaId?: string

  @IsArray()
  @IsOptional()
  libraries?: Partial<Library>[]

  @IsArray()
  @IsOptional()
  staticItems?: Partial<PlaybackQueueItem>[]
}
