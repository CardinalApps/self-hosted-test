import { Injectable, Logger } from '@nestjs/common'
import { InjectRepository, InjectDataSource } from '@nestjs/typeorm'
import { Repository, DataSource, DeepPartial, In } from 'typeorm'
import { v4 as uuid } from 'uuid'

import { PhotoAlbum, PhotoAlbumComputed } from './photo-album.entity'
import { PhotoAlbumEntry } from './photo-album-entry.entity'
import { PhotoAlbumMetadata } from './photo-album-metadata.entity'
import { PhotoAlbumEntryService } from './photo-album-entry.service'
import { PhotoAlbumAggregate, PhotoAlbumSampleThumbnail } from './types'

import { Photo } from '../photo/photo.entity'
import { PhotoThumbnail } from '../photo/photo-thumbnail.entity'
import { User } from '../user/user.entity'
import { EventService } from '../event/event.service'

import { GetPhotoAlbumsDto } from './dtos/GetPhotoAlbums.dto'

import { isRowId } from '../../utils/identifiers'

/**
 * How many of an album's photos are sampled for the thumbnails that the album
 * card renders.
 */
export const SAMPLE_THUMBNAIL_PHOTOS = 4

@Injectable()
export class PhotoAlbumService {
  constructor(
    @InjectDataSource()
    private dataSource: DataSource,
    @InjectRepository(PhotoAlbum)
    private photoAlbumRepository: Repository<PhotoAlbum>,
    @InjectRepository(PhotoAlbumEntry)
    private photoAlbumEntryRepository: Repository<PhotoAlbumEntry>,
    @InjectRepository(PhotoAlbumMetadata)
    private photoAlbumMetadataRepository: Repository<PhotoAlbumMetadata>,
    @InjectRepository(PhotoThumbnail)
    private photoThumbnailRepository: Repository<PhotoThumbnail>,
    private readonly photoAlbumEntryService: PhotoAlbumEntryService,
    private readonly eventService: EventService,
  ) {}

  /**
   * Returns a page of photo albums with their aggregates attached.
   *
   * The optional `user` is the seam for the user-scoped albums that v1.0.0
   * wants: every read here filters through it, so wiring it up is a matter of
   * handing the request's user down from the controller.
   */
  async getPhotoAlbums(getPhotoAlbumsDto: GetPhotoAlbumsDto, user?: User): Promise<[PhotoAlbumComputed[], number]> {
    const { take, skip, order, orderBy, metadata, thumbnails } = getPhotoAlbumsDto

    const [albums, total] = await this.photoAlbumRepository.findAndCount({
      take,
      skip,
      where: {
        ...(user && { user: { id: user.id } }),
      },
      relations: {
        metadata,
      },
      order: {
        [orderBy]: order,
      },
    })

    const ids = albums.map((album) => album.id)
    const aggregates = await this.getAlbumAggregates(ids)
    const samples = thumbnails ? await this.getSampleThumbnails(ids) : null

    const computed = albums.map((album) => {
      const aggregate = aggregates.get(album.id)

      return Object.assign(album as PhotoAlbumComputed, {
        numEntries: aggregate?.numEntries || 0,
        size: aggregate?.size || 0,
        ...(samples && { thumbnails: samples.get(album.id) || [] }),
      })
    })

    return [computed, total]
  }

  /**
   * Returns the total number of photo albums.
   */
  async countPhotoAlbums(user?: User): Promise<number> {
    return await this.photoAlbumRepository.count({
      where: {
        ...(user && { user: { id: user.id } }),
      },
    })
  }

  /**
   * Gets a single photo album by either of its identifiers: the numeric row ID
   * (given as a number, or as the all-digits string that arrives in a URL
   * param) or the UUID album ID.
   */
  async getPhotoAlbum(id: number | string, includePhotos = true, includeMetadata = true, user?: User): Promise<PhotoAlbum | null> {
    const where = isRowId(id)
      ? { id: Number(id) }
      : { photoAlbumId: String(id) }

    const photoAlbum = await this.photoAlbumRepository.find({
      where: {
        ...where,
        ...(user && { user: { id: user.id } }),
      },
      relations: {
        entries: includePhotos ? { photo: true } : false,
        metadata: includeMetadata,
      },
    })

    if (!photoAlbum.length) {
      return null
    }

    return photoAlbum[0]
  }

  /**
   * Returns the entry count and the total byte size of every album in the
   * given set, in a single query.
   */
  async getAlbumAggregates(photoAlbumIds: number[]): Promise<Map<number, PhotoAlbumAggregate>> {
    const aggregates = new Map<number, PhotoAlbumAggregate>()

    if (!photoAlbumIds.length) {
      return aggregates
    }

    const rows = await this.photoAlbumEntryRepository
      .createQueryBuilder('entry')
      .innerJoin('entry.photoAlbum', 'album')
      .leftJoin('entry.photo', 'photo')
      .leftJoin('photo.file', 'file')
      .select('album.id', 'albumId')
      .addSelect('COUNT(entry.id)', 'numEntries')
      .addSelect('COALESCE(SUM(file.size), 0)', 'size')
      .where('album.id IN (:...photoAlbumIds)', { photoAlbumIds })
      .groupBy('album.id')
      .getRawMany()

    // Postgres hands back bigint aggregates as strings, SQLite as numbers.
    for (const row of rows) {
      aggregates.set(Number(row.albumId), {
        numEntries: Number(row.numEntries) || 0,
        size: Number(row.size) || 0,
      })
    }

    return aggregates
  }

  /**
   * Returns a handful of thumbnails per album for the album card, featured
   * photo first. Two queries regardless of how many albums are asked for.
   */
  async getSampleThumbnails(photoAlbumIds: number[]): Promise<Map<number, PhotoAlbumSampleThumbnail[]>> {
    const samples = new Map<number, PhotoAlbumSampleThumbnail[]>()

    if (!photoAlbumIds.length) {
      return samples
    }

    for (const id of photoAlbumIds) {
      samples.set(id, [])
    }

    const entryRows = await this.photoAlbumEntryRepository
      .createQueryBuilder('entry')
      .innerJoin('entry.photoAlbum', 'album')
      .innerJoin('entry.photo', 'photo')
      .select('album.id', 'albumId')
      .addSelect('photo.id', 'photoId')
      .where('album.id IN (:...photoAlbumIds)', { photoAlbumIds })
      .orderBy('album.id', 'ASC')
      .addOrderBy('entry.featured', 'DESC')
      .addOrderBy('entry.id', 'ASC')
      .getRawMany()

    const photoIdsByAlbum = new Map<number, number[]>()

    for (const row of entryRows) {
      const albumId = Number(row.albumId)
      const sampled = photoIdsByAlbum.get(albumId) || []

      if (sampled.length < SAMPLE_THUMBNAIL_PHOTOS) {
        sampled.push(Number(row.photoId))
        photoIdsByAlbum.set(albumId, sampled)
      }
    }

    const sampledPhotoIds = Array.from(new Set([...photoIdsByAlbum.values()].flat()))

    if (!sampledPhotoIds.length) {
      return samples
    }

    const thumbnails = await this.photoThumbnailRepository.find({
      where: { photo: { id: In(sampledPhotoIds) } },
      relations: { photo: true },
    })

    const thumbnailsByPhoto = new Map<number, PhotoAlbumSampleThumbnail[]>()

    for (const thumbnail of thumbnails) {
      const { photo, ...rest } = thumbnail
      const forPhoto = thumbnailsByPhoto.get(photo.id) || []

      forPhoto.push({ ...rest, photo: { id: photo.id, photoId: photo.photoId } })
      thumbnailsByPhoto.set(photo.id, forPhoto)
    }

    for (const [albumId, photoIds] of photoIdsByAlbum) {
      samples.set(albumId, photoIds.flatMap((photoId) => thumbnailsByPhoto.get(photoId) || []))
    }

    return samples
  }

  /**
   * Creates a new photo album.
   */
  async createPhotoAlbum(name = 'New Photo Album'): Promise<PhotoAlbum> {
    const photoAlbum = await this.photoAlbumRepository.save({
      photoAlbumId: uuid(),
      name,
    })

    return photoAlbum
  }

  /**
   * Updates a photo album.
   */
  async updatePhotoAlbum(id: number, update: Partial<PhotoAlbum>): Promise<PhotoAlbum> {
    const result = await this.photoAlbumRepository.update(id, update)

    if (result?.affected !== 1) {
      Logger.error(`Error updating photo album ${id}`)
    }

    return await this.getPhotoAlbum(id)
  }

  /**
   * Deletes a photo album. Does not delete photo entities.
   */
  async deletePhotoAlbums(ids: number | number[]): Promise<boolean> {
    if (!Array.isArray(ids)) {
      ids = [ids]
    }

    const deleted = await this.photoAlbumRepository.delete(ids)

    if (deleted?.affected === ids.length) {
      return true
    } else {
      Logger.log(`Unexpected amount of deleted photo albums. Wanted to delete: (${ids.length}), but deleted (${deleted?.affected}) instead.`, 'Photo Albums')
      return false
    }
  }

  /**
   * Adds a photo to one or more photo albums.
   */
  async addPhotoToAlbums(photo: DeepPartial<Photo>, photoAlbumIds: number[] = []): Promise<void> {
    for (const photoAlbumId of photoAlbumIds) {
      await this.photoAlbumEntryService.addEntriesToPhotoAlbum(photoAlbumId, [photo.id])
    }
  }

  /**
   * Removes a photo from one or more photo albums.
   *
   * @returns The number of entries that were removed.
   */
  async removePhotoFromAlbums(photo: DeepPartial<Photo>, photoAlbumIds: number[] = []): Promise<number> {
    let removed = 0

    for (const photoAlbumId of photoAlbumIds) {
      removed += await this.photoAlbumEntryService.removePhotosFromPhotoAlbum(photoAlbumId, [photo.id])
    }

    return removed
  }
}
