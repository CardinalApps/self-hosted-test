import { Injectable, Logger } from '@nestjs/common'
import { InjectRepository, InjectDataSource } from '@nestjs/typeorm'
import { Repository, DataSource, FindManyOptions, In } from 'typeorm'
import { v4 as uuid } from 'uuid'

import { PhotoAlbum } from './photo-album.entity'
import { PhotoAlbumEntry } from './photo-album-entry.entity'

import { Photo } from '../photo/photo.entity'
import { EventService } from '../event/event.service'

import { GetPhotoAlbumEntriesDto } from './dtos/GetPhotoAlbumEntries.dto'

/**
 * Every write to the entry table funnels through this service. It owns the
 * album's featured photo too, because `featured` is a column on the entry row
 * and both membership writes have to keep it correct.
 */
@Injectable()
export class PhotoAlbumEntryService {
  constructor(
    @InjectDataSource()
    private dataSource: DataSource,
    @InjectRepository(PhotoAlbum)
    private photoAlbumRepository: Repository<PhotoAlbum>,
    @InjectRepository(PhotoAlbumEntry)
    private photoAlbumEntryRepository: Repository<PhotoAlbumEntry>,
    @InjectRepository(Photo)
    private photoRepository: Repository<Photo>,
    private readonly eventService: EventService,
  ) {}

  /**
   * Adds photos to a photo album, addressed by their numeric row IDs. Photos
   * that are already in the album, and IDs that address nothing, are counted as
   * skipped rather than treated as an error, which keeps a bulk write from
   * failing wholesale over one stale ID.
   */
  async addEntriesToPhotoAlbum(photoAlbumId: number, photoIds: number[]): Promise<{ added: number, skipped: number }> {
    const requested = Array.from(new Set(photoIds || []))

    if (!requested.length) {
      return { added: 0, skipped: 0 }
    }

    const knownPhotos = await this.photoRepository.find({
      where: { id: In(requested) },
      select: { id: true },
    })
    const knownPhotoIds = new Set(knownPhotos.map((photo) => photo.id))

    const existingEntries = await this.photoAlbumEntryRepository.find({
      where: {
        photoAlbum: { id: photoAlbumId },
        photo: { id: In(requested) },
      },
      relations: { photo: true },
    })
    const existingPhotoIds = new Set(existingEntries.map((entry) => entry.photo.id))

    const toInsert = requested.filter((id) => knownPhotoIds.has(id) && !existingPhotoIds.has(id))

    if (toInsert.length) {
      await this.photoAlbumEntryRepository.save(toInsert.map((id) => ({
        photoAlbumEntryId: uuid(),
        photo: { id },
        photoAlbum: { id: photoAlbumId },
      })))
    }

    await this.ensureAlbumHasFeaturedPhoto(photoAlbumId, toInsert[0])

    return { added: toInsert.length, skipped: requested.length - toInsert.length }
  }

  /**
   * Gets the entries from a single photo album.
   *
   * @param photoAlbumId
   */
  async getPhotoAlbumEntries(
    photoAlbumId: number,
    getPhotoAlbumEntries: GetPhotoAlbumEntriesDto,
  ): Promise<[PhotoAlbumEntry[], number]> {
    const { take, skip, order, orderBy, joinPhoto, joinPhotoAlbum, featured } = getPhotoAlbumEntries
    const query = {
      where: {
        photoAlbum: {
          id: photoAlbumId,
        },
        ...(typeof featured === 'boolean' && { featured }),
      },
      take,
      skip,
      relations: {
        photo: joinPhoto ? { thumbnail: true, file: true, metadata: false } : false,
        photoAlbum: joinPhotoAlbum,
      },
      order: {
        [orderBy]: order,
      },
    } as FindManyOptions<PhotoAlbumEntry>
    return await this.photoAlbumEntryRepository.findAndCount(query)
  }

  /**
   * Returns the total number of entries in a photo album.
   */
  async countPhotoAlbumEntries(photoAlbumId: number): Promise<number> {
    return await this.photoAlbumEntryRepository.count({
      where: {
        photoAlbum: {
          id: photoAlbumId,
        },
      },
    })
  }

  /**
   * Removes entries from a photo album. Does not delete the album, nor the
   * photo entities that the entries point at.
   *
   * This is the canonical removal path; the photo-scoped removal funnels into
   * it so that the featured photo is kept correct no matter which way a photo
   * leaves an album.
   *
   * @param photoAlbumId The album to remove the entries from.
   * @param ids Entry IDs. Entries that belong to another album are ignored.
   * @returns The number of entries that were removed.
   */
  async removeEntriesFromPhotoAlbum(photoAlbumId: number, ids: number | number[]): Promise<number> {
    if (!Array.isArray(ids)) {
      ids = [ids]
    }

    if (!ids.length) {
      return 0
    }

    const doomed = await this.photoAlbumEntryRepository.find({
      where: {
        id: In(ids),
        photoAlbum: { id: photoAlbumId },
      },
    })

    if (!doomed.length) {
      Logger.log(`Unexpected amount of deleted photo album entries. Wanted to delete: (${ids.length}), but deleted (0) instead.`, 'Photo Albums')
      return 0
    }

    const removedTheFeatured = doomed.some((entry) => entry.featured)

    const deleted = await this.photoAlbumEntryRepository.delete({
      id: In(doomed.map((entry) => entry.id)),
    })

    const affected = deleted?.affected || 0

    if (affected !== ids.length) {
      Logger.log(`Unexpected amount of deleted photo album entries. Wanted to delete: (${ids.length}), but deleted (${affected}) instead.`, 'Photo Albums')
    }

    if (removedTheFeatured) {
      await this.ensureAlbumHasFeaturedPhoto(photoAlbumId)
    }

    return affected
  }

  /**
   * Removes photos from a photo album, addressed by their numeric row IDs.
   * Photos that are not in the album are ignored.
   *
   * @returns The number of entries that were removed.
   */
  async removePhotosFromPhotoAlbum(photoAlbumId: number, photoIds: number[]): Promise<number> {
    const requested = Array.from(new Set(photoIds || []))

    if (!requested.length) {
      return 0
    }

    const entries = await this.photoAlbumEntryRepository.find({
      where: {
        photoAlbum: { id: photoAlbumId },
        photo: { id: In(requested) },
      },
    })

    if (!entries.length) {
      return 0
    }

    return await this.removeEntriesFromPhotoAlbum(photoAlbumId, entries.map((entry) => entry.id))
  }

  /**
   * Returns the featured entries of a photo album. An album that has been
   * written to through this service holds at most one.
   */
  async getFeaturedEntries(photoAlbumId: number, joinPhoto = false): Promise<PhotoAlbumEntry[]> {
    return await this.photoAlbumEntryRepository.find({
      where: {
        featured: true,
        photoAlbum: { id: photoAlbumId },
      },
      relations: { photo: joinPhoto },
      order: { id: 'ASC' },
    })
  }

  /**
   * Features one of an album's photos, clearing whichever photo was featured
   * before it. Returns null when the photo is not in the album.
   */
  async setFeaturedPhoto(photoAlbumId: number, photoId: number): Promise<PhotoAlbumEntry | null> {
    const entry = await this.photoAlbumEntryRepository.findOne({
      where: {
        photoAlbum: { id: photoAlbumId },
        photo: { id: photoId },
      },
    })

    if (!entry) {
      return null
    }

    await this.clearFeatured(photoAlbumId, entry.id)
    await this.photoAlbumEntryRepository.update({ id: entry.id }, { featured: true })

    return await this.photoAlbumEntryRepository.findOne({
      where: { id: entry.id },
      relations: { photo: true },
    })
  }

  /**
   * Keeps the album's featured photo a singleton: promotes a photo when there
   * is none, and drops the extras when there is more than one. An album that
   * holds no photos is left without one.
   *
   * @param [fallbackPhotoId] Preferred promotion candidate, e.g. the photo that
   * was just added.
   */
  async ensureAlbumHasFeaturedPhoto(photoAlbumId: number, fallbackPhotoId?: number): Promise<void> {
    const featured = await this.getFeaturedEntries(photoAlbumId)

    if (featured.length === 1) {
      return
    }

    if (featured.length > 1) {
      await this.clearFeatured(photoAlbumId, featured[0].id)
      return
    }

    const promoted = (fallbackPhotoId
      ? await this.photoAlbumEntryRepository.findOne({
          where: {
            photoAlbum: { id: photoAlbumId },
            photo: { id: fallbackPhotoId },
          },
        })
      : null
    ) || await this.photoAlbumEntryRepository.findOne({
      where: { photoAlbum: { id: photoAlbumId } },
      order: { id: 'ASC' },
    })

    if (!promoted) {
      return
    }

    await this.photoAlbumEntryRepository.update({ id: promoted.id }, { featured: true })
  }

  /**
   * Clears the featured flag across an album, optionally sparing one entry.
   */
  private async clearFeatured(photoAlbumId: number, exceptEntryId?: number): Promise<void> {
    const featured = await this.getFeaturedEntries(photoAlbumId)
    const toClear = featured
      .filter((entry) => entry.id !== exceptEntryId)
      .map((entry) => entry.id)

    if (toClear.length) {
      await this.photoAlbumEntryRepository.update({ id: In(toClear) }, { featured: false })
    }
  }
}
