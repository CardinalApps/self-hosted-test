import { Controller, Get, Param, Query } from '@nestjs/common'
import { ApiTags } from '@nestjs/swagger'

import { TvService, TvShowListItem } from './tv.service'

import { GetTvShowDto } from './dtos/GetTvShow.dto'
import { GetTvShowsDto } from './dtos/GetTvShows.dto'
import { GetTvShowEpisodesDto } from './dtos/GetTvShowEpisodes.dto'
import { GetTvEpisodeDto } from './dtos/GetTvEpisode.dto'
import { GetTvEpisodesDto } from './dtos/GetTvEpisodes.dto'
import { GetRecentlyAddedTvDto } from './dtos/GetRecentlyAddedTv.dto'

import { RecentlyAddedTvItem, TvEpisodeDetail, TvEpisodeListItem, TvShowDetail } from '../cinema/types'
import { CurrentUser } from '../../decorators/CurrentUser.decorator'
import { StandardEndpoint } from '../../decorators/StandardEndpoint.decorator'

@Controller('cinema')
@ApiTags('Cinema')
export class TvController {
  constructor(private readonly tvService: TvService) {}

  /**
   * Query TV shows.
   */
  @Get('/shows')
  @StandardEndpoint({
    summary: 'Query TV shows.',
    description: 'Sortable by title, year, the date the show was indexed or the date of its newest episode. `q` searches the title, `genre` takes a cinema genre id, and `libraries` restricts the results to the shows whose episode files live under those libraries.',
    capabilities: ['TVShows.Read'],
  })
  async getShows(@CurrentUser() user, @Query() query: GetTvShowsDto): Promise<[TvShowListItem[], number]> {
    return await this.tvService.query(query, user)
  }

  /**
   * Get a single TV show.
   */
  @Get('/show/:id')
  @StandardEndpoint({
    summary: 'Get a single TV show.',
    description: 'The show with its genres, artwork rows, extras, and its seasons carrying each season\'s episode count and how many of them this user has finished. Specials sort last.',
    capabilities: ['TVShows.Read'],
  })
  async getShow(@CurrentUser() user, @Param() { id }: GetTvShowDto): Promise<TvShowDetail> {
    return await this.tvService.getShow(id, user)
  }

  /**
   * Query the episodes of a show.
   */
  @Get('/show/:id/episodes')
  @StandardEndpoint({
    summary: 'Query the episodes of a TV show.',
    description: 'Pass `season` to limit the results to one season number (0 is the specials season). Each episode carries its playable videos and this user\'s progress through it.',
    capabilities: ['TVEpisodes.Read'],
  })
  async getShowEpisodes(
    @CurrentUser() user,
    @Param() { id }: GetTvShowDto,
    @Query() query: GetTvShowEpisodesDto,
  ): Promise<[TvEpisodeListItem[], number]> {
    return await this.tvService.getShowEpisodes(id, query, user)
  }

  /**
   * Query episodes across every show.
   */
  @Get('/episodes')
  @StandardEndpoint({
    summary: 'Query TV episodes.',
    description: 'Episodes of every show, newest first by default, which is what the recently added shelf is built from. Pass `show` to scope it to one show.',
    capabilities: ['TVEpisodes.Read'],
  })
  async getEpisodes(@CurrentUser() user, @Query() query: GetTvEpisodesDto): Promise<[TvEpisodeListItem[], number]> {
    return await this.tvService.queryEpisodes(query, user)
  }

  /**
   * The Recently Added TV shelf.
   */
  @Get('/tv/recently-added')
  @StandardEndpoint({
    summary: 'Query recently added TV.',
    description: 'The latest episode arrivals, newest first, as cards. Episodes that arrived in the same indexing run are one card: an `episode` card for a lone episode, a `season` card for several episodes of one season, and a `series` card for episodes across seasons or a show that is entirely new to the library. `poster` names the artwork owner to draw (the season\'s poster when it has one, otherwise the show\'s), or is null when neither has a poster. Paged over cards, and `libraries` restricts the arrivals to files under those libraries.',
    capabilities: ['TVEpisodes.Read'],
  })
  async getRecentlyAdded(@Query() query: GetRecentlyAddedTvDto): Promise<[RecentlyAddedTvItem[], number]> {
    return await this.tvService.getRecentlyAdded(query)
  }

  /**
   * Get a single episode.
   */
  @Get('/episode/:id')
  @StandardEndpoint({
    summary: 'Get a single TV episode.',
    description: 'The episode with its show and season, its versions (each one the parts of one file set, with the video, its embedded tracks and its chapters), the sidecar subtitle files read from disk at request time, the artwork rows and this user\'s resume position.',
    capabilities: ['TVEpisodes.Read'],
  })
  async getEpisode(@CurrentUser() user, @Param() { id }: GetTvEpisodeDto): Promise<TvEpisodeDetail> {
    return await this.tvService.getEpisode(id, user)
  }
}
