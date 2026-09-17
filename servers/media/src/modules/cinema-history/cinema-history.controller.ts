import { Body, Controller, Delete, Get, Patch, Query } from '@nestjs/common'
import { ApiTags } from '@nestjs/swagger'

import { CinemaHistory } from './cinema-history.entity'
import { CinemaHistoryService, NextUpEntry } from './cinema-history.service'

import { UpsertCinemaHistoryEntryDto } from './dtos/UpsertCinemaHistoryEntry.dto'
import { GetCinemaHistoryEntriesDto } from './dtos/GetCinemaHistoryEntries.dto'
import { DeleteCinemaHistoryEntriesDto } from './dtos/DeleteCinemaHistoryEntries.dto'
import { GetContinueWatchingDto } from './dtos/GetContinueWatching.dto'
import { GetNextUpDto } from './dtos/GetNextUp.dto'

import { CurrentUser } from '../../decorators/CurrentUser.decorator'
import { StandardEndpoint } from '../../decorators/StandardEndpoint.decorator'

@Controller('cinema/history')
@ApiTags('Cinema')
export class CinemaHistoryController {
  constructor(private readonly cinemaHistoryService: CinemaHistoryService) {}

  /**
   * Everything the user started and has not finished.
   */
  @Get('/continue-watching')
  @StandardEndpoint({
    summary: 'Get the continue watching shelf.',
    description: 'Worked out from the history at request time, not stored in advance: one entry per movie or episode the user watched at least a minute of and has not finished, most recently watched first.',
    capabilities: ['CinemaHistory.Read'],
  })
  async getContinueWatching(
    @CurrentUser() user,
    @Query() query: GetContinueWatchingDto,
  ): Promise<[CinemaHistory[], number]> {
    return await this.cinemaHistoryService.continueWatching(user, query)
  }

  /**
   * The next episode of every show the user is in the middle of.
   */
  @Get('/next-up')
  @StandardEndpoint({
    summary: 'Get the next up shelf.',
    description: 'For every show with at least one finished episode, the first unfinished episode after the furthest one finished. Specials are never offered. Shows are ordered by the most recent completion.',
    capabilities: ['CinemaHistory.Read'],
  })
  async getNextUp(@CurrentUser() user, @Query() query: GetNextUpDto): Promise<[NextUpEntry[], number]> {
    return await this.cinemaHistoryService.nextUp(user, query)
  }

  /**
   * Query the user's watch history.
   */
  @Get()
  @StandardEndpoint({
    summary: 'Query watch history for the currently logged in user.',
    capabilities: ['CinemaHistory.Read'],
  })
  async queryHistory(
    @CurrentUser() user,
    @Query() query: GetCinemaHistoryEntriesDto,
  ): Promise<[CinemaHistory[], number]> {
    return await this.cinemaHistoryService.query(user, query)
  }

  /**
   * Save the user's position in a video.
   */
  @Patch()
  @StandardEndpoint({
    summary: 'Save watch progress.',
    description: 'Upserts the viewing that belongs to the given queue item. The queue item must belong to the caller and reference the given video. Progress is the position over the video\'s duration, and a viewing counts as watched from 90% onwards, after which it stays watched.',
    capabilities: ['CinemaHistory.Create'],
    errors: {
      400: ['The queue item does not reference that video'],
      403: ['The queue item belongs to another user'],
    },
  })
  async upsertHistoryEntry(
    @CurrentUser() user,
    @Body() upsertCinemaHistoryEntryDto: UpsertCinemaHistoryEntryDto,
  ): Promise<CinemaHistory> {
    return await this.cinemaHistoryService.upsertPlaybackEntry(user, upsertCinemaHistoryEntryDto)
  }

  /**
   * Delete viewings.
   */
  @Delete()
  @StandardEndpoint({
    summary: 'Delete watch history entries.',
    description: 'Pass the playback entry ids to delete, or `all` to clear the caller\'s history. Deleting an entry takes away the resume position it carried.',
    capabilities: ['CinemaHistory.Delete'],
    errors: {
      400: ['Neither ids nor all was given'],
    },
  })
  async deleteHistoryEntries(
    @CurrentUser() user,
    @Body() deleteCinemaHistoryEntriesDto: DeleteCinemaHistoryEntriesDto,
  ): Promise<number> {
    return await this.cinemaHistoryService.deleteEntries(user, deleteCinemaHistoryEntriesDto)
  }
}
