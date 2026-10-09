import { applyDecorators } from '@nestjs/common'
import { ApiPropertyOptional } from '@nestjs/swagger'
import { Transform } from 'class-transformer'
import { IsOptional, IsString, MaxLength } from 'class-validator'

import { SEARCH_MAX_LENGTH } from '../utils/search'

// Trims the term and treats a blank one as absent. Anything but a string is left for IsString to reject.
const toSearchTerm = ({ value }) => typeof value === 'string' ? (value.trim() || undefined) : value

// The `search` query parameter of a list endpoint. Services apply it with andWhereContains.
export function SearchQuery(description: string): PropertyDecorator {
  return applyDecorators(
    ApiPropertyOptional({
      type: String,
      maxLength: SEARCH_MAX_LENGTH,
      description: `${description} Case-insensitive, matches anywhere in the text, and \`%\` and \`_\` are literal. Surrounding whitespace is trimmed, and a blank term applies no filter.`,
    }),
    Transform(toSearchTerm),
    IsOptional(),
    IsString(),
    MaxLength(SEARCH_MAX_LENGTH),
  )
}
