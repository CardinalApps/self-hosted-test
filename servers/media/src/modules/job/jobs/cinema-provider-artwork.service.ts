import { Injectable, Scope } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { ObjectLiteral, Repository, SelectQueryBuilder } from 'typeorm'

import { JobTask } from '../job-task.entity'
import { JobTaskStatus, JobTaskType } from '../enums'
import { JobProcessor } from '../types'

import { CinemaArtwork } from '../../cinema/cinema-artwork.entity'
import { CinemaArtworkLookup } from '../../cinema/cinema-artwork-lookup.entity'
import { CinemaArtworkKind, CinemaArtworkOwnerType } from '../../cinema/enums'
import { ProviderKindsByOwnerType } from '../../cinema/artwork-layout'
import { Movie } from '../../movie/movie.entity'
import { TvShow } from '../../tv/tv-show.entity'
import { TvSeason } from '../../tv/tv-season.entity'
import { CatalogService } from '../../catalog/catalog.service'
import { ArtworkOwner, ProviderArtworkService, pickArtwork } from '../../provider-artwork/provider-artwork.service'

import { log, LogModule, LogLevel } from '../../../utils/logging'

// A title the Catalog had nothing usable for is asked about again after this long
export const LOOKUP_INTERVAL_MS = 7 * 24 * 60 * 60 * 1000

// Until the Media Server has a language setting, English then textless
const PREFERRED_LANGUAGES = ['en']

type OwnerQuery = { ownerType: CinemaArtworkOwnerType, query: () => SelectQueryBuilder<ObjectLiteral> }

/**
 * The cinema_provider_artwork job fills the posters and backdrops the artwork job found no file for,
 * from the Catalog API. It runs after that job, so files on disk always come first, and it leaves
 * alone any kind that already has artwork from anywhere.
 */
@Injectable({ scope: Scope.TRANSIENT })
export class CinemaProviderArtworkJobService implements JobProcessor {
  constructor(
    @InjectRepository(JobTask)
    private readonly jobTaskRepository: Repository<JobTask>,
    @InjectRepository(CinemaArtworkLookup)
    private readonly lookupRepository: Repository<CinemaArtworkLookup>,
    @InjectRepository(CinemaArtwork)
    private readonly artworkRepository: Repository<CinemaArtwork>,
    @InjectRepository(Movie)
    private readonly movieRepository: Repository<Movie>,
    @InjectRepository(TvShow)
    private readonly tvShowRepository: Repository<TvShow>,
    @InjectRepository(TvSeason)
    private readonly tvSeasonRepository: Repository<TvSeason>,
    private readonly catalogService: CatalogService,
    private readonly providerArtworkService: ProviderArtworkService,
  ) {}

  // Same reason as the artwork job's cursors: a title the Catalog can't help with stays "missing"
  private readonly cursors: Record<CinemaArtworkOwnerType, number> = {
    [CinemaArtworkOwnerType.MOVIE]: 0,
    [CinemaArtworkOwnerType.SHOW]: 0,
    [CinemaArtworkOwnerType.SEASON]: 0,
    [CinemaArtworkOwnerType.EPISODE]: 0,
  }

  private filled = 0

  /*
   * Owners of one type above the cursor that have an id the Catalog takes, lack at least one kind
   * the Catalog can supply, and were not asked about within the lookup interval.
   */
  private missingOwnersQuery<T extends ObjectLiteral>(
    repository: Repository<T>,
    ownerType: CinemaArtworkOwnerType,
    publicIdColumn: string,
    withId: (qb: SelectQueryBuilder<T>) => SelectQueryBuilder<T>,
  ): SelectQueryBuilder<T> {
    const alias = 'owner'
    const qb = withId(repository.createQueryBuilder(alias))

    const missing = ProviderKindsByOwnerType[ownerType].map((kind, i) => `NOT EXISTS ${qb.subQuery()
      .select('1')
      .from(CinemaArtwork, `a${i}`)
      .where(`a${i}.ownerType = :ownerType AND a${i}.ownerId = ${alias}.${publicIdColumn} AND a${i}.kind = :kind${i} AND a${i}.deletedAt IS NULL`)
      .getQuery()}`)
    const kindParams = Object.fromEntries(ProviderKindsByOwnerType[ownerType].map((kind, i) => [`kind${i}`, kind]))

    const recentlyAsked = qb.subQuery()
      .select('1')
      .from(CinemaArtworkLookup, 'lookup')
      .where(`lookup.ownerType = :ownerType AND lookup.ownerId = ${alias}.${publicIdColumn} AND lookup.checkedAt > :since AND lookup.deletedAt IS NULL`)
      .getQuery()

    return qb
      .andWhere(`${alias}.id > :cursor`, { cursor: this.cursors[ownerType] })
      .andWhere(`(${missing.join(' OR ')})`)
      .andWhere(`NOT EXISTS ${recentlyAsked}`)
      .setParameters({ ownerType, since: new Date(Date.now() - LOOKUP_INTERVAL_MS), ...kindParams })
      .select(`${alias}.id`, 'id')
      .addSelect(`${alias}.${publicIdColumn}`, 'publicId')
      .orderBy(`${alias}.id`, 'ASC')
  }

  private ownerQueries(): OwnerQuery[] {
    return [
      {
        ownerType: CinemaArtworkOwnerType.MOVIE,
        query: () => this.missingOwnersQuery(this.movieRepository, CinemaArtworkOwnerType.MOVIE, 'movieId',
          (qb) => qb.where('(owner.tmdbId IS NOT NULL OR owner.imdbId IS NOT NULL)')),
      },
      {
        ownerType: CinemaArtworkOwnerType.SHOW,
        query: () => this.missingOwnersQuery(this.tvShowRepository, CinemaArtworkOwnerType.SHOW, 'tvShowId',
          (qb) => qb.where('owner.tvdbId IS NOT NULL')),
      },
      {
        ownerType: CinemaArtworkOwnerType.SEASON,
        query: () => this.missingOwnersQuery(this.tvSeasonRepository, CinemaArtworkOwnerType.SEASON, 'tvSeasonId',
          (qb) => qb.innerJoin('owner.show', 'show').where('show.tvdbId IS NOT NULL')),
      },
    ]
  }

  async countWork(): Promise<number> {
    if (!await this.catalogService.isActive()) {
      return 0
    }

    let total = 0
    for (const { query } of this.ownerQueries()) {
      total += (await query().getRawMany()).length
    }
    return total
  }

  async getWork(exclude: number[], batchSize: number): Promise<string[]> {
    if (!await this.catalogService.isActive()) {
      return []
    }

    const targets: string[] = []

    for (const { ownerType, query } of this.ownerQueries()) {
      if (targets.length >= batchSize) {
        break
      }

      const rows = await query().limit(batchSize - targets.length).getRawMany<{ id: number, publicId: string }>()

      for (const row of rows) {
        targets.push(`${ownerType}:${row.publicId}`)
        this.cursors[ownerType] = Math.max(this.cursors[ownerType], Number(row.id))
      }
    }

    return targets
  }

  async executeTask(task: JobTask): Promise<JobTask> {
    await this.jobTaskRepository.update({ id: task.id }, {
      type: JobTaskType.DOWNLOAD_CINEMA_PROVIDER_ARTWORK,
      status: JobTaskStatus.RUNNING,
    } as Partial<JobTask>)

    const owner = this.parseTarget(task.target)
    if (!owner) {
      return await this.taskEnd(task, JobTaskStatus.ERRORED, { errorMessage: `Unrecognized artwork target "${task.target}".` })
    }

    const ref = await this.providerArtworkService.refFor(owner)
    if (!ref) {
      return await this.taskEnd(task, JobTaskStatus.COMPLETED)
    }

    const have = new Set((await this.artworkRepository.find({ where: { ownerType: owner.type, ownerId: owner.id } })).map((row) => row.kind))
    const kinds = ProviderKindsByOwnerType[owner.type].filter((kind) => !have.has(kind))
    if (!kinds.length) {
      return await this.taskEnd(task, JobTaskStatus.COMPLETED)
    }

    // A Catalog that can't answer leaves no lookup behind, so the next run asks again
    let listing
    try {
      listing = await this.providerArtworkService.listingFor(ref, kinds)
    } catch (err) {
      return await this.taskEnd(task, JobTaskStatus.ERRORED, {
        errorMessage: `The Catalog could not be asked about ${ref.subject} ${ref.ref}: ${err instanceof Error ? err.message : err}`,
      })
    }

    const filled: CinemaArtworkKind[] = []
    const failures: string[] = []

    for (const kind of kinds) {
      const item = pickArtwork(listing.items, kind, PREFERRED_LANGUAGES)
      if (!item) {
        continue
      }
      try {
        await this.providerArtworkService.apply(owner, kind, item)
        filled.push(kind)
      } catch (err) {
        failures.push(`${kind}: ${err instanceof Error ? err.message : err}`)
      }
    }

    if (failures.length) {
      return await this.taskEnd(task, JobTaskStatus.ERRORED, { errorMessage: failures.join('; ') })
    }

    /* A provider that didn't answer, because it was down or switched off, may have art for this title, so
       the title is only marked as asked about once every provider has answered */
    if (listing.providers.every((entry) => entry.status === 'ok' || entry.status === 'not_found')) {
      await this.recordLookup(owner, filled.length)
    }
    this.filled += filled.length

    return await this.taskEnd(task, JobTaskStatus.COMPLETED, {
      results: { message: filled.length ? `Downloaded ${filled.join(' and ')} from the Catalog.` : 'The Catalog had no artwork to fill in.' },
    })
  }

  async finalizeRun(): Promise<void> {
    log(LogModule.JOBS, LogLevel.INFO, `Online artwork filled ${this.filled} kind(s) this run`)
  }

  private async recordLookup(owner: ArtworkOwner, filled: number): Promise<void> {
    const existing = await this.lookupRepository.findOne({ where: { ownerType: owner.type, ownerId: owner.id } })
    await this.lookupRepository.save({ ...(existing ?? {}), ownerType: owner.type, ownerId: owner.id, checkedAt: new Date(), filled })
  }

  private parseTarget(target: string): ArtworkOwner | null {
    const separator = (target ?? '').indexOf(':')
    if (separator < 1) {
      return null
    }
    const type = target.slice(0, separator) as CinemaArtworkOwnerType
    const id = target.slice(separator + 1)
    return id && ProviderKindsByOwnerType[type]?.length ? { type, id } : null
  }

  private async taskEnd(task: JobTask, status: JobTaskStatus, other: Partial<JobTask> = {}): Promise<JobTask> {
    await this.jobTaskRepository.update({ id: task.id }, { status, ...other })
    return await this.jobTaskRepository.findOne({ where: { id: task.id } })
  }
}
