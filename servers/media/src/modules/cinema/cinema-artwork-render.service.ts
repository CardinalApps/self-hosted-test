import * as fs from 'fs'
import { Injectable, Logger } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { Repository } from 'typeorm'
import { v4 as uuid } from 'uuid'

import { CinemaArtwork } from './cinema-artwork.entity'
import { ARTWORK_RUNGS, ArtworkRung, isWidthMeasured, outputFor, rungSizes } from './artwork-layout'
import { CinemaArtworkKind, CinemaArtworkOwnerType } from './enums'
import { ThumbnailService } from '../thumbnail/thumbnail.service'

import { getAppDir } from '../../utils/env'

/**
 * Renders the sizes the artwork jobs leave for later, the first time a client asks for one. The
 * source is the original image when one is on disk, and otherwise the largest size already rendered
 * that is at least as big.
 */
@Injectable()
export class CinemaArtworkRenderService {
  private readonly inFlight = new Map<string, Promise<CinemaArtwork | null>>()

  constructor(
    @InjectRepository(CinemaArtwork)
    private readonly artworkRepository: Repository<CinemaArtwork>,
    private readonly thumbnailService: ThumbnailService,
  ) {}

  async render(ownerType: CinemaArtworkOwnerType, ownerId: string, kind: CinemaArtworkKind, rung: ArtworkRung, rows: CinemaArtwork[]): Promise<CinemaArtwork | null> {
    const key = `${ownerType}:${ownerId}:${kind}:${rung}`
    const existing = this.inFlight.get(key)
    if (existing) {
      return existing
    }

    const flight = this.renderOnce(ownerType, ownerId, kind, rung, rows)
      .catch((err) => {
        Logger.warn(`Could not render ${rung} ${kind} for ${ownerType} ${ownerId}: ${err instanceof Error ? err.message : err}`, 'Cinema')
        return null
      })
    this.inFlight.set(key, flight)
    try {
      return await flight
    } finally {
      this.inFlight.delete(key)
    }
  }

  private async renderOnce(ownerType: CinemaArtworkOwnerType, ownerId: string, kind: CinemaArtworkKind, rung: ArtworkRung, rows: CinemaArtwork[]): Promise<CinemaArtwork | null> {
    const sizes = rungSizes(kind, rung)
    if (!sizes || !rows.length) {
      return null
    }

    const source = await this.sourceFor(kind, sizes, rows)
    if (!source) {
      return null
    }

    const sourceRow = rows[0]
    const rendered = await this.thumbnailService.createThumbnails({
      absoluteFilePath: source,
      sizes: { [rung]: sizes },
      withoutEnlargement: true,
      ...outputFor(kind),
    })

    const file = rendered.files[rung]
    if (rendered.status !== 'success' || !file?.relativeSrc) {
      return null
    }

    return await this.artworkRepository.save(this.artworkRepository.create({
      artworkId: uuid(),
      ownerType,
      ownerId,
      kind,
      source: sourceRow.source,
      sourcePath: sourceRow.sourcePath,
      size: rung,
      relativeSrc: file.relativeSrc,
      width: file.width,
      height: file.height,
      bytes: file.size,
      format: file.format,
      provider: sourceRow.provider,
      catalogItemId: sourceRow.catalogItemId,
    }))
  }

  /*
   * The original when it is an image file on disk: a sidecar or a downloaded provider image. An
   * embedded cover lives inside a video, so for those only a rendered size that is big enough will do.
   */
  private async sourceFor(kind: CinemaArtworkKind, sizes: [number | null, number | null], rows: CinemaArtwork[]): Promise<string | null> {
    const original = rows.find((row) => row.sourcePath && /\.(jpe?g|png|webp)$/i.test(row.sourcePath))?.sourcePath
    if (original && await fs.promises.access(original).then(() => true, () => false)) {
      return original
    }

    const needed = (isWidthMeasured(kind) ? sizes[0] : sizes[1]) ?? 0
    const measure = (row: CinemaArtwork) => (isWidthMeasured(kind) ? row.width : row.height) ?? 0
    const larger = rows
      .filter((row) => measure(row) >= needed)
      .sort((a, b) => measure(a) - measure(b))[0]

    return larger ? getAppDir(larger.relativeSrc) : null
  }
}

/**
 * The closest rendered size to the one asked for: the next smaller one, else the next larger.
 */
export function closestRendered(rows: CinemaArtwork[], rung: ArtworkRung): CinemaArtwork | null {
  const wanted = ARTWORK_RUNGS.indexOf(rung)
  const ranked = rows
    .filter((row) => ARTWORK_RUNGS.includes(row.size as ArtworkRung))
    .map((row) => ({ row, index: ARTWORK_RUNGS.indexOf(row.size as ArtworkRung) }))

  const smaller = ranked.filter(({ index }) => index < wanted).sort((a, b) => b.index - a.index)[0]
  const larger = ranked.filter(({ index }) => index > wanted).sort((a, b) => a.index - b.index)[0]

  return (smaller ?? larger)?.row ?? null
}
