import { Type } from 'class-transformer'
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Length,
  Max,
  Min,
  ValidateNested,
} from 'class-validator'
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'

import type { ForcedMethod } from './device'

export class VideoCapabilityDto {
  @ApiProperty({ description: 'Codec, by the index\'s names: h264, hevc, av1, vp9, vp8, mpeg2, mpeg4, vc1.' })
  @IsString()
  @Length(1, 32)
  codec: string

  @ApiPropertyOptional({ type: [String], description: 'Profiles taken, e.g. baseline, main, high, high10 (H.264); main, main10 (HEVC). Omitted: any.' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(16)
  @IsString({ each: true })
  profiles?: string[]

  @ApiPropertyOptional({ description: 'Highest level, as a decimal (4.1, 5.1).' })
  @IsOptional()
  @IsNumber()
  maxLevel?: number

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  maxBitDepth?: number

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  maxWidth?: number

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  maxHeight?: number

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  maxFrameRate?: number

  @ApiPropertyOptional({ type: [String], description: 'HDR formats shown, or mapped to SDR by the client: hdr10, hdr10plus, hlg, dolbyvision. Omitted or empty: SDR only.' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(8)
  @IsString({ each: true })
  hdr?: string[]
}

export class AudioCapabilityDto {
  @ApiProperty({ description: 'Codec: aac, ac3, eac3, dts, truehd, mp3, mp2, flac, opus, vorbis, pcm, alac.' })
  @IsString()
  @Length(1, 32)
  codec: string

  @ApiPropertyOptional({ description: 'Only where the client really takes no more; omitted when it downmixes.' })
  @IsOptional()
  @IsInt()
  maxChannels?: number

  @ApiPropertyOptional({ description: 'Passed through to a receiver rather than decoded. Information only.' })
  @IsOptional()
  @IsBoolean()
  passthrough?: boolean
}

export class HlsCapabilitiesDto {
  @ApiPropertyOptional({ type: [VideoCapabilityDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(32)
  @ValidateNested({ each: true })
  @Type(() => VideoCapabilityDto)
  video?: VideoCapabilityDto[]

  @ApiPropertyOptional({ type: [AudioCapabilityDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(32)
  @ValidateNested({ each: true })
  @Type(() => AudioCapabilityDto)
  audio?: AudioCapabilityDto[]

  @ApiPropertyOptional({ description: 'The largest HLS media segment the player buffers, in bytes. A copied video whose planned segments would be larger is converted instead. Roku: about 20 MB.' })
  @IsOptional()
  @IsInt()
  @Min(1_000_000)
  maxSegmentBytes?: number
}

export class DeviceProfileDto {
  @ApiPropertyOptional({ description: 'Free text for logs: roku, web.' })
  @IsOptional()
  @IsString()
  @Length(0, 32)
  client?: string

  @ApiPropertyOptional({ type: [String], description: 'Containers played progressively: mkv, webm, mp4, mov.' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(16)
  @IsString({ each: true })
  containers?: string[]

  @ApiProperty({ type: [VideoCapabilityDto] })
  @IsArray()
  @ArrayMaxSize(32)
  @ValidateNested({ each: true })
  @Type(() => VideoCapabilityDto)
  video: VideoCapabilityDto[]

  @ApiProperty({ type: [AudioCapabilityDto] })
  @IsArray()
  @ArrayMaxSize(32)
  @ValidateNested({ each: true })
  @Type(() => AudioCapabilityDto)
  audio: AudioCapabilityDto[]

  @ApiPropertyOptional({ type: HlsCapabilitiesDto, description: 'What plays inside HLS when that is less than what plays progressively (web, through MSE).' })
  @IsOptional()
  @ValidateNested()
  @Type(() => HlsCapabilitiesDto)
  hls?: HlsCapabilitiesDto
}

export class PlaybackRequestDto {
  @ApiProperty({ description: 'The player asking. One user\'s player has one live transcode session; a new request ends the previous one.' })
  @IsString()
  @Length(1, 128)
  playerId: string

  @ApiPropertyOptional({ description: 'Where playback starts, in seconds.' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  startSeconds?: number

  @ApiPropertyOptional({ description: 'The streamIndex of the audio track to play. Omitted: the server picks.' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  audioStreamIndex?: number

  @ApiPropertyOptional({ description: 'Bits per second the whole stream may use. Omitted: no cap.' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(64_000)
  @Max(1_000_000_000)
  maxBitrate?: number

  @ApiPropertyOptional({ description: 'Decide only: start no session and end none.' })
  @IsOptional()
  @IsBoolean()
  preview?: boolean

  @ApiPropertyOptional({ enum: ['direct', 'remux', 'audio', 'full'], description: 'For the test bench and support, not for apps.' })
  @IsOptional()
  @IsIn(['direct', 'remux', 'audio', 'full'])
  force?: ForcedMethod

  @ApiProperty({ type: DeviceProfileDto })
  @ValidateNested()
  @Type(() => DeviceProfileDto)
  device: DeviceProfileDto
}
