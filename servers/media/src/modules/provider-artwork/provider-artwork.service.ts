import * as fs from 'fs'
import { Injectable } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { Repository } from 'typeorm'
import { v4 as uuid } from 'uuid'
import {
  CatalogArtworkItem,
  CatalogArtworkKind,
  CatalogArtworkListing,
  CatalogSubject,
} from '@cardinalapps/topology/dist/cjs'

import { CinemaArtwork } from '../cinema/cinema-artwork.entity'
import { CinemaArtworkSelection } from '../cinema/cinema-artwork-selection.entity'
import { CinemaArtworkKind, CinemaArtworkOwnerType, CinemaArtworkSource } from '../cinema/enums'
import { ProviderKindsByOwnerType, SizesByKind, outputFor } from '../cinema/artwork-layout'
import { Movie } from '../movie/movie.entity'
import { TvShow } from '../tv/tv-show.entity'
import { TvSeason } from '../tv/tv-season.entity'
import { ThumbnailService, unrenderableImageReason } from '../thumbnail/thumbnail.service'
import { CatalogCloudService } from '../catalog/catalog-cloud.service'

import { getAppDir } from '../../utils/env'

export type ArtworkOwner = { type: CinemaArtworkOwnerType, id: string }

export type CatalogRef = { subject: CatalogSubject, ref: string, season?: number }

export class ProviderArtworkError extends Error {
  constructor(message: string, readonly reason: 'unknown_owner' | 'unsupported_kind' | 'not_offered' | 'unrenderable' | 'missing') {
    super(message)
    this.name = 'ProviderArtworkError'
  }
}

// Cinema kinds map one-to-one onto the Catalog's for everything the Catalog can supply
const CATALOG_KIND: Partial<Record<CinemaArtworkKind, CatalogArtworkKind>> = {
  [CinemaArtworkKind.POSTER]: 'poster',
  [CinemaArtworkKind.BACKDROP]: 'backdrop',
  [CinemaArtworkKind.BANNER]: 'banner',
  [CinemaArtworkKind.LOGO]: 'logo',
  [CinemaArtworkKind.CLEARART]: 'clearart',
}

// Text on a backdrop fights whatever is drawn over it, so textless backdrops come first
const TEXTLESS_FIRST: ReadonlySet<CinemaArtworkKind> = new Set([CinemaArtworkKind.BACKDROP])

/**
 * The best item of one kind: in a preferred language (textless first for backdrops), then
 * textless, then anything; the provider's score breaks ties.
 */
export function pickArtwork(items: CatalogArtworkItem[], kind: CinemaArtworkKind, languages: string[]): CatalogArtworkItem | null {
  const catalogKind = CATALOG_KIND[kind]
  const candidates = items.filter((item) => item.kind === catalogKind)

  const rank = (item: CatalogArtworkItem): number => {
    const preferred = item.language !== null && languages.includes(item.language)
    const textless = item.language === null
    if (TEXTLESS_FIRST.has(kind)) {
      return textless ? 0 : preferred ? 1 : 2
    }
    return preferred ? 0 : textless ? 1 : 2
  }

  return [...candidates].sort((a, b) => rank(a) - rank(b) || b.score - a.score)[0] ?? null
}

/**
 * Turns Catalog items into Cinema artwork: downloads the original, keeps it on disk, renders the
 * sizes Cinema shows, and swaps them in for the kind's current rows.
 */
@Injectable()
export class ProviderArtworkService {
  constructor(
    @InjectRepository(CinemaArtwork)
    private readonly artworkRepository: Repository<CinemaArtwork>,
    @InjectRepository(CinemaArtworkSelection)
    private readonly selectionRepository: Repository<CinemaArtworkSelection>,
    @InjectRepository(Movie)
    private readonly movieRepository: Repository<Movie>,
    @InjectRepository(TvShow)
    private readonly tvShowRepository: Repository<TvShow>,
    @InjectRepository(TvSeason)
    private readonly tvSeasonRepository: Repository<TvSeason>,
    private readonly thumbnailService: ThumbnailService,
    private readonly catalogCloudService: CatalogCloudService,
  ) {}

  /**
   * The Catalog ref for an owner, or null when it has no id the Catalog takes. A season is asked
   * about through its show.
   */
  async refFor(owner: ArtworkOwner): Promise<CatalogRef | null | undefined> {
    switch (owner.type) {
      case CinemaArtworkOwnerType.MOVIE: {
        const movie = await this.movieRepository.findOne({ where: { movieId: owner.id } })
        if (!movie) {
          return undefined
        }
        if (movie.tmdbId) {
          return { subject: 'movie', ref: `tmdb:${movie.tmdbId}` }
        }
        return movie.imdbId ? { subject: 'movie', ref: `imdb:${movie.imdbId}` } : null
      }

      case CinemaArtworkOwnerType.SHOW: {
        const show = await this.tvShowRepository.findOne({ where: { tvShowId: owner.id } })
        if (!show) {
          return undefined
        }
        return show.tvdbId ? { subject: 'show', ref: `tvdb:${show.tvdbId}` } : null
      }

      case CinemaArtworkOwnerType.SEASON: {
        const season = await this.tvSeasonRepository.findOne({ where: { tvSeasonId: owner.id }, relations: ['show'] })
        if (!season) {
          return undefined
        }
        return season.show?.tvdbId ? { subject: 'show', ref: `tvdb:${season.show.tvdbId}`, season: season.number } : null
      }

      default:
        return null
    }
  }

  supportsKind(owner: ArtworkOwner, kind: CinemaArtworkKind): boolean {
    return ProviderKindsByOwnerType[owner.type].includes(kind)
  }

  /**
   * The Catalog's listing for an owner, narrowed to the kinds it can show and, for a season, to that
   * season's own art.
   */
  async listingFor(ref: CatalogRef, kinds: CinemaArtworkKind[]): Promise<CatalogArtworkListing> {
    const catalogKinds = kinds.map((kind) => CATALOG_KIND[kind]).filter(Boolean) as CatalogArtworkKind[]
    return await this.catalogCloudService.getListing(ref.subject, ref.ref, { kinds: catalogKinds, season: ref.season })
  }

  async selectionFor(owner: ArtworkOwner, kind: CinemaArtworkKind): Promise<CinemaArtworkSelection | null> {
    return await this.selectionRepository.findOne({ where: { ownerType: owner.type, ownerId: owner.id, kind } })
  }

  async rowsFor(owner: ArtworkOwner, kind: CinemaArtworkKind): Promise<CinemaArtwork[]> {
    return await this.artworkRepository.find({ where: { ownerType: owner.type, ownerId: owner.id, kind } })
  }

  /**
   * Downloads one item and makes it the owner's artwork of that kind, replacing whatever rows the
   * kind had.
   */
  async apply(owner: ArtworkOwner, kind: CinemaArtworkKind, item: CatalogArtworkItem): Promise<CinemaArtwork[]> {
    const image = await this.catalogCloudService.download(item.id, 'original')
    if (!image) {
      throw new ProviderArtworkError(`The Catalog no longer has ${item.id}`, 'missing')
    }

    const reason = await unrenderableImageReason(image.bytes)
    if (reason) {
      throw new ProviderArtworkError(`${item.id} cannot be rendered: ${reason}`, 'unrenderable')
    }

    const extension = image.contentType === 'image/png' ? 'png' : 'jpg'
    const originalPath = getAppDir(ProviderArtworkService.originalsDir, `${item.id}.${extension}`)
    await fs.promises.mkdir(getAppDir(ProviderArtworkService.originalsDir), { recursive: true })
    await fs.promises.writeFile(originalPath, image.bytes)

    const rendered = await this.thumbnailService.createThumbnails({
      buffer: image.bytes,
      fileName: `${owner.type}_${kind}_${item.id}.${extension}`,
      fileExtension: extension,
      sizes: SizesByKind[kind] ?? {},
      withoutEnlargement: true,
      ...outputFor(kind),
    })

    if (rendered.status !== 'success') {
      throw new ProviderArtworkError(`Rendering ${item.id} failed`, 'unrenderable')
    }

    const rows = Object.entries(rendered.files)
      .filter(([, file]) => file?.relativeSrc)
      .map(([size, file]) => this.artworkRepository.create({
        artworkId: uuid(),
        ownerType: owner.type,
        ownerId: owner.id,
        kind,
        source: CinemaArtworkSource.PROVIDER,
        sourcePath: originalPath,
        size,
        relativeSrc: file.relativeSrc,
        width: file.width,
        height: file.height,
        bytes: file.size,
        format: file.format,
        provider: item.provider,
        catalogItemId: item.id,
      }))

    await this.removeRows(owner, kind, originalPath)
    return await this.artworkRepository.save(rows)
  }

  /**
   * Applies an item a user picked and pins it. The item must be one the Catalog offers for this
   * owner and kind, so an id can't be borrowed from another title.
   */
  async select(owner: ArtworkOwner, kind: CinemaArtworkKind, catalogItemId: string, selectedBy?: string): Promise<CinemaArtwork[]> {
    if (!this.supportsKind(owner, kind)) {
      throw new ProviderArtworkError(`A ${owner.type} has no online ${kind}`, 'unsupported_kind')
    }

    const ref = await this.refFor(owner)
    if (ref === undefined) {
      throw new ProviderArtworkError(`No ${owner.type} ${owner.id}`, 'unknown_owner')
    }
    if (ref === null) {
      throw new ProviderArtworkError(`This ${owner.type} has no id the Catalog takes`, 'not_offered')
    }

    const listing = await this.listingFor(ref, [kind])
    const item = listing.items.find((candidate) => candidate.id === catalogItemId && candidate.kind === CATALOG_KIND[kind])
    if (!item) {
      throw new ProviderArtworkError(`${catalogItemId} is not offered for this ${owner.type}`, 'not_offered')
    }

    const rows = await this.apply(owner, kind, item)

    const existing = await this.selectionFor(owner, kind)
    await this.selectionRepository.save({
      ...(existing ?? {}),
      ownerType: owner.type,
      ownerId: owner.id,
      kind,
      catalogItemId,
      selectedBy,
    })

    return rows
  }

  /**
   * Drops a pick and the kind's rows, handing the kind back to the artwork jobs.
   */
  async resetToAutomatic(owner: ArtworkOwner, kind: CinemaArtworkKind): Promise<void> {
    await this.selectionRepository.delete({ ownerType: owner.type, ownerId: owner.id, kind })
    await this.removeRows(owner, kind)
  }

  // Removes a kind's rows and their files, and any downloaded original nothing uses any more
  private async removeRows(owner: ArtworkOwner, kind: CinemaArtworkKind, keepOriginal?: string): Promise<void> {
    const rows = await this.rowsFor(owner, kind)
    if (!rows.length) {
      return
    }
    await this.artworkRepository.remove(rows)
    await Promise.all(rows.map((row) => fs.promises.rm(getAppDir(row.relativeSrc), { force: true })))

    const originals = new Set(rows
      .filter((row) => row.source === CinemaArtworkSource.PROVIDER && row.sourcePath && row.sourcePath !== keepOriginal)
      .map((row) => row.sourcePath as string))

    for (const original of originals) {
      if (!await this.artworkRepository.count({ where: { sourcePath: original } })) {
        await fs.promises.rm(original, { force: true })
      }
    }
  }

  static readonly originalsDir = 'cinema_artwork_originals'
}
