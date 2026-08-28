import { Type } from 'class-transformer'
import {
  ArrayMaxSize,
  IsArray,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator'
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'

import { MAX_EVENTS_PER_REQUEST } from '../types'

export class TelemetryEventDto {
  @ApiProperty({ description: 'Dot namespaced event identifier, eg. `page_view`.' })
  @IsString()
  @MaxLength(64)
  type: string

  @ApiPropertyOptional({
    type: 'object',
    additionalProperties: true,
    description: 'Enumerated values describing the event. Anything free-form is dropped.',
  })
  @IsOptional()
  @IsObject()
  props?: Record<string, unknown>
}

export class IngestTelemetryEventsDto {
  @ApiProperty({ type: [TelemetryEventDto] })
  @IsArray()
  @ArrayMaxSize(MAX_EVENTS_PER_REQUEST)
  @ValidateNested({ each: true })
  @Type(() => TelemetryEventDto)
  events: TelemetryEventDto[]
}
