import { ApiProperty } from '@nestjs/swagger'

import { CinemaExtraType, CinemaVideoRole } from '../../cinema/enums'
import { MatchOverrideTarget } from '../enums'

export class MatchOverrideMovieResponse {
  @ApiProperty()
  title: string

  @ApiProperty({ type: Number, nullable: true })
  year: number | null

  @ApiProperty({ type: String, nullable: true })
  edition: string | null
}

export class MatchOverrideShowResponse {
  @ApiProperty()
  title: string

  @ApiProperty({ type: Number, nullable: true })
  year: number | null
}

export class MatchOverrideEpisodeResponse {
  @ApiProperty()
  season: number

  @ApiProperty()
  episode: number

  @ApiProperty({ type: Number, nullable: true })
  endEpisode: number | null
}

export class MatchOverrideIdsResponse {
  @ApiProperty({ type: String, nullable: true })
  imdb: string | null

  @ApiProperty({ type: String, nullable: true })
  tmdb: string | null

  @ApiProperty({ type: String, nullable: true })
  tvdb: string | null
}

export class MatchOverrideResponse {
  @ApiProperty()
  matchOverrideId: string

  @ApiProperty({ enum: ['movies', 'tv'] })
  mediaType: string

  @ApiProperty({ enum: MatchOverrideTarget })
  target: MatchOverrideTarget

  @ApiProperty({ description: 'Relative to the movies or TV folder.' })
  path: string

  @ApiProperty({ type: MatchOverrideMovieResponse, nullable: true })
  movie: MatchOverrideMovieResponse | null

  @ApiProperty({ type: MatchOverrideShowResponse, nullable: true })
  show: MatchOverrideShowResponse | null

  @ApiProperty({ type: MatchOverrideEpisodeResponse, nullable: true })
  episode: MatchOverrideEpisodeResponse | null

  @ApiProperty({ type: MatchOverrideIdsResponse })
  ids: MatchOverrideIdsResponse

  @ApiProperty({ type: String, nullable: true, description: 'The userId of the local user who last set the override.' })
  createdBy: string | null

  @ApiProperty()
  createdAt: Date

  @ApiProperty()
  updatedAt: Date
}

export class MatchedMovieResponse {
  @ApiProperty()
  movieId: string

  @ApiProperty()
  title: string

  @ApiProperty({ type: Number, nullable: true })
  year: number | null
}

export class MatchedShowResponse {
  @ApiProperty()
  tvShowId: string

  @ApiProperty()
  title: string

  @ApiProperty({ type: Number, nullable: true })
  year: number | null
}

export class MatchedEpisodeResponse {
  @ApiProperty()
  tvEpisodeId: string

  @ApiProperty()
  number: number

  @ApiProperty({ type: Number, nullable: true })
  endNumber: number | null

  @ApiProperty()
  title: string
}

export class MatchedItemNoteResponse {
  @ApiProperty({ description: 'The run log event, e.g. `file_unsorted`.' })
  event: string

  @ApiProperty()
  reason: string
}

export class MatchedItemResponse {
  @ApiProperty()
  fileId: string

  @ApiProperty({ description: 'Relative to the movies or TV folder.' })
  path: string

  @ApiProperty({ enum: CinemaVideoRole, nullable: true })
  role: CinemaVideoRole | null

  @ApiProperty({ type: MatchedMovieResponse, nullable: true })
  movie: MatchedMovieResponse | null

  @ApiProperty({ type: MatchedShowResponse, nullable: true })
  show: MatchedShowResponse | null

  @ApiProperty({ type: Number, nullable: true })
  season: number | null

  @ApiProperty({ type: MatchedEpisodeResponse, nullable: true })
  episode: MatchedEpisodeResponse | null

  @ApiProperty({ type: String, nullable: true })
  edition: string | null

  @ApiProperty({ enum: CinemaExtraType, nullable: true })
  extraType: CinemaExtraType | null

  @ApiProperty({ type: String, nullable: true })
  extraTitle: string | null

  @ApiProperty({ type: [MatchedItemNoteResponse], description: 'The indexer\'s current notes about the file\'s name.' })
  notes: MatchedItemNoteResponse[]

  @ApiProperty({ type: String, nullable: true, description: 'Why the file could not be re-resolved, if it could not.' })
  error: string | null
}

export class MatchOverrideResultResponse {
  @ApiProperty({ type: MatchOverrideResponse })
  override: MatchOverrideResponse

  @ApiProperty({ type: [MatchedItemResponse], description: 'Every indexed file the override covers, as it resolves now.' })
  items: MatchedItemResponse[]
}

export class AppliedMatchOverridesResponse {
  @ApiProperty({ type: [MatchOverrideResponse], description: 'The overrides that apply to the path, the most specific first.' })
  overrides: MatchOverrideResponse[]
}
