import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Put,
  Query,
} from '@nestjs/common'
import { ApiConflictResponse, ApiNotFoundResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger'

import { CinemaMatchService } from './cinema-match.service'
import { PutMatchOverrideDto } from './dtos/PutMatchOverride.dto'
import { GetMatchOverridesDto } from './dtos/GetMatchOverrides.dto'
import { GetAppliedMatchOverridesDto } from './dtos/GetAppliedMatchOverrides.dto'
import { DeleteMatchOverrideDto } from './dtos/DeleteMatchOverride.dto'
import {
  AppliedMatchOverridesResponse,
  MatchOverrideResponse,
  MatchOverrideResultResponse,
} from './dtos/MatchOverrideResponse.dto'

import { CurrentUser } from '../../decorators/CurrentUser.decorator'
import { StandardEndpoint } from '../../decorators/StandardEndpoint.decorator'
import { User } from '../user/user.entity'

const CONFLICT = 'Indexing is running or paused. Corrections wait for it to finish.'

@Controller('cinema/match-overrides')
@ApiTags('Cinema')
export class CinemaMatchController {
  constructor(
    private readonly cinemaMatchService: CinemaMatchService,
  ) {}

  /**
   * List the match overrides.
   */
  @Get('/')
  @StandardEndpoint({
    summary: 'Query match overrides.',
    description: 'Corrections to what the indexer made of movie and TV files and show folders, each keyed by its path relative to the movies or TV folder. Returns the overrides and their total count.',
    capabilities: ['Indexing.Read'],
  })
  async list(@Query() query: GetMatchOverridesDto): Promise<[MatchOverrideResponse[], number]> {
    return await this.cinemaMatchService.list(query)
  }

  /**
   * Get the overrides that apply to a file or folder.
   */
  @Get('/applied')
  @StandardEndpoint({
    summary: 'Get the match overrides that apply to a path.',
    description: 'The override of the file or folder itself, then the folder overrides above it, the most specific first. For a file, the first one to name a show gives it its show.',
    capabilities: ['Indexing.Read'],
  })
  @ApiOkResponse({ type: AppliedMatchOverridesResponse })
  async applied(@Query() query: GetAppliedMatchOverridesDto): Promise<AppliedMatchOverridesResponse> {
    return await this.cinemaMatchService.applied(query)
  }

  /**
   * Create or replace an override.
   */
  @Put('/')
  @StandardEndpoint({
    summary: 'Correct a match.',
    description: 'Gives a movie file a movie, a TV file an episode and or a show, or a TV folder a show for every file below it. Replaces the override the path already has. The covered files are re-resolved before the response, which lists what each one is now. The override outlives re-indexing and resets of the index.',
    capabilities: ['Indexing.Operate'],
    errors: {
      400: ['The identity does not fit the media type and target', 'A year is not plausible', 'The path leaves the library'],
    },
  })
  @ApiOkResponse({ type: MatchOverrideResultResponse })
  @ApiNotFoundResponse({ description: 'The file is not in the index, or the folder is not in the library.' })
  @ApiConflictResponse({ description: CONFLICT })
  async put(@Body() dto: PutMatchOverrideDto, @CurrentUser() user: User): Promise<MatchOverrideResultResponse> {
    return await this.cinemaMatchService.put(dto, user)
  }

  /**
   * Delete an override.
   */
  @Delete('/:matchOverrideId')
  @StandardEndpoint({
    summary: 'Delete a match correction.',
    description: 'Every file the override covered goes back to the identity its names give it. The response lists what each one is now.',
    capabilities: ['Indexing.Operate'],
  })
  @ApiOkResponse({ type: MatchOverrideResultResponse })
  @ApiNotFoundResponse({ description: 'There is no override with that id.' })
  @ApiConflictResponse({ description: CONFLICT })
  async delete(@Param() { matchOverrideId }: DeleteMatchOverrideDto): Promise<MatchOverrideResultResponse> {
    return await this.cinemaMatchService.delete(matchOverrideId)
  }
}
