import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common'
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm'
import { DataSource, MoreThan, Repository } from 'typeorm'

import { Photo } from './photo.entity'
import { PhotoMetadata } from './photo-metadata.entity'
import { PhotoService } from './photo.service'
import { findTakenAtCandidate, parseTakenAt, PhotoMetadataValue } from './utils/taken-at'

import { DatabaseService } from '../database/database.service'
import { isOptionEnabled, OPTIONS } from '../../utils/options'

const BATCH_SIZE = 500

const GOOGLE_PHOTOS_FORMAT = 'GooglePhotos'

/**
 * Every metadata key that can date a photo, lowercased to match the way
 * findTakenAtCandidate() compares them. Narrowing the metadata query to these
 * keeps a batch at a handful of rows per photo instead of every Exif tag the
 * camera wrote.
 */
const TAKEN_AT_METADATA_KEYS = [
  'phototakentime.formatted',
  'createdate',
  'datetimeoriginal',
  'gpsdatestamp',
  'gpstimestamp',
  'modifydate',
  'creationtime.formatted',
]

type MetadataRow = PhotoMetadataValue & {
  photoId: number
  metadataFormat: string
}

/**
 * Repairs the photo dates that the timezone offset bug skewed.
 *
 * Servers at a positive UTC offset stored every Exif-dated photo shifted by
 * exactly that offset, because the date sanitizer dropped the `+` from the
 * offset and Date.parse then read the wall time as UTC. The raw metadata rows
 * kept their original strings throughout, so the correct instant can be
 * recomputed from the database alone, with no access to the photo files.
 *
 * This runs once per install: it recomputes every photo's date the way the
 * indexer would today and writes back only the rows that come out different,
 * which is why it is safe on servers the bug never touched, and why photos
 * dated from a file name or from the file's stat times come through unchanged.
 */
@Injectable()
export class PhotoDateRepairService implements OnApplicationBootstrap {
  constructor(
    @InjectDataSource()
    private dataSource: DataSource,
    @InjectRepository(Photo)
    private photoRepository: Repository<Photo>,
    @InjectRepository(PhotoMetadata)
    private photoMetadataRepository: Repository<PhotoMetadata>,
    private readonly photoService: PhotoService,
    private readonly databaseService: DatabaseService,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    await this.repairSkewedDates()
  }

  /**
   * Recomputes every photo's date from its stored metadata and corrects the
   * rows that disagree. A failure leaves the marker unset so the next boot
   * tries again, rather than leaving a library half repaired forever.
   */
  async repairSkewedDates(): Promise<void> {
    if (isOptionEnabled(await this.databaseService.getOption(OPTIONS.PHOTO_TAKEN_AT_TIMEZONE_REPAIR_DONE.name))) {
      return
    }

    let scanned = 0
    let repaired = 0
    let cursor = 0

    try {
      for (;;) {
        const batch = await this.photoRepository.find({
          where: { id: MoreThan(cursor) },
          order: { id: 'ASC' },
          take: BATCH_SIZE,
          select: {
            id: true,
            takenAt: true,
            timestamp: true,
            takenOnDay: true,
            file: { id: true, absolutePath: true },
          },
          relations: { file: true },
        })

        if (!batch.length) {
          break
        }

        cursor = batch[batch.length - 1].id
        scanned += batch.length

        const updates = await this.findRepairsFor(batch)

        if (updates.length) {
          await this.dataSource.transaction(async (manager) => {
            for (const update of updates) {
              await manager.update(Photo, update.id, {
                takenAt: update.takenAt as unknown as Date,
                timestamp: update.timestamp,
                takenOnDay: update.takenOnDay,
              })
            }
          })

          repaired += updates.length
        }
      }

      await this.databaseService.saveOption(OPTIONS.PHOTO_TAKEN_AT_TIMEZONE_REPAIR_DONE.name, true)

      if (scanned) {
        Logger.log(`Checked ${scanned} photos for dates skewed by the timezone offset bug, repaired ${repaired}`, 'Photos')
      }
    } catch (error) {
      Logger.error('Could not repair photo dates skewed by the timezone offset bug, will try again on the next boot', 'Photos')
      Logger.error(error)
    }
  }

  /**
   * Works out which photos in a batch hold a date that differs from the one
   * their metadata resolves to today.
   */
  private async findRepairsFor(batch: Photo[]): Promise<{ id: number, takenAt: string, timestamp: number, takenOnDay: string }[]> {
    const metadata = await this.readTakenAtMetadata(batch.map((photo) => photo.id))
    const updates = []

    for (const photo of batch) {
      const rows = metadata.get(photo.id) ?? []

      try {
        const parsed = parseTakenAt(findTakenAtCandidate({
          googlePhotosMetadata: rows.filter((row) => row.metadataFormat === GOOGLE_PHOTOS_FORMAT),
          exifMetadata: rows.filter((row) => row.metadataFormat !== GOOGLE_PHOTOS_FORMAT),
          dateFromFilePath: photo.file?.absolutePath ? this.photoService.getDateFromFilePath(photo.file.absolutePath) : null,
        }))

        // Nothing in the database dates this photo, so there is nothing to
        // compare against and no business overwriting whatever it holds.
        if (!parsed) {
          continue
        }

        const takenOnDay = parsed.toDateString()
        const timestamp = parsed.getTime()
        const unchanged = Date.parse(String(photo.takenAt)) === timestamp
          && Number(photo.timestamp) === timestamp
          && photo.takenOnDay === takenOnDay

        if (unchanged) {
          continue
        }

        updates.push({ id: photo.id, takenAt: parsed.toString(), timestamp, takenOnDay })
      } catch (error) {
        Logger.error(`Could not recompute the date of photo ${photo.id}`, 'Photos')
        Logger.error(error)
      }
    }

    return updates
  }

  /**
   * Reads the date-bearing metadata of a batch of photos, grouped by photo and
   * kept in insertion order so the resolution reads the same rows in the same
   * order the indexer did.
   */
  private async readTakenAtMetadata(photoIds: number[]): Promise<Map<number, MetadataRow[]>> {
    const rows: MetadataRow[] = await this.photoMetadataRepository
      .createQueryBuilder('metadata')
      .innerJoin('metadata.photo', 'photo')
      .select('photo.id', 'photoId')
      .addSelect('metadata.metaKey', 'metaKey')
      .addSelect('metadata.metaValue', 'metaValue')
      .addSelect('metadata.metadataFormat', 'metadataFormat')
      .where('photo.id IN (:...photoIds)', { photoIds })
      .andWhere('LOWER(metadata.metaKey) IN (:...keys)', { keys: TAKEN_AT_METADATA_KEYS })
      .orderBy('metadata.id', 'ASC')
      .getRawMany()

    const grouped = new Map<number, MetadataRow[]>()

    for (const row of rows) {
      const photoId = Number(row.photoId)
      const existing = grouped.get(photoId)

      if (existing) {
        existing.push(row)
      } else {
        grouped.set(photoId, [row])
      }
    }

    return grouped
  }
}
