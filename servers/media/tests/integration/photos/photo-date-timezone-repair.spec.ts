import * as os from 'os'
import * as path from 'path'
import { getRepositoryToken } from '@nestjs/typeorm'
import { Repository } from 'typeorm'

import { createTestApp, destroyTestApp, TestApp } from '../../helpers/create-app'
import { Photo } from '../../../src/modules/photo/photo.entity'
import { PhotoMetadata } from '../../../src/modules/photo/photo-metadata.entity'
import { File } from '../../../src/modules/indexing/entities/file.entity'
import { Option } from '../../../src/modules/database/option.entity'

/*
 * The name of the done-marker is a compatibility contract with every database
 * already in the field, so the spec pins the literal rather than the constant.
 */
const REPAIR_DONE_OPTION = 'photo_taken_at_timezone_repair_done'

/*
 * Before the sanitizer fix, a stringified Exif date lost the `+` of its UTC
 * offset. `Date.parse` accepts the result but ignores the orphaned offset and
 * reads the wall time as UTC, so the stored instant moved forward by exactly
 * the offset. The metadata rows below are the originals, untouched; the
 * `SKEWED` instants are what the old code wrote into the photo table from them.
 */
const PARIS_EXIF = 'Sun Mar 10 2024 14:22:35 GMT+0100 (Central European Standard Time)'
const PARIS_CORRECT = Date.parse('2024-03-10T13:22:35Z')
const PARIS_SKEWED = Date.parse('2024-03-10T14:22:35Z')

const KATHMANDU_EXIF = 'Sun Mar 10 2024 21:45:10 GMT+0545 (Nepal Time)'
const KATHMANDU_CORRECT = Date.parse('2024-03-10T16:00:10Z')
const KATHMANDU_SKEWED = Date.parse('2024-03-10T21:45:10Z')

/*
 * GPS dates are stored as the two raw Exif tags. The indexer turns them into a
 * UTC instant and then stringifies it in the server's zone, which is where the
 * `+` used to be lost.
 */
const GPS_DATE_STAMP = '2024:03:10'
const GPS_TIME_STAMP = '18:30:00'
const GPS_CORRECT = Date.parse('2024-03-10T18:30:00Z')
const GPS_SKEWED = Date.parse('2024-03-10T19:30:00Z')

/*
 * A negative offset kept its sign through the old sanitizer, so photos indexed
 * west of Greenwich were never skewed and must come out of the repair byte for
 * byte identical.
 */
const NEW_YORK_EXIF = 'Sun Mar 10 2024 09:15:00 GMT-0500 (Eastern Standard Time)'
const NEW_YORK_CORRECT = Date.parse('2024-03-10T14:15:00Z')

/*
 * A file name carries no zone, so the indexer reads it as local time with no
 * offset in the string at all - nothing the sanitizer could damage.
 */
const FILENAME_PHOTO = 'IMG_20240310_193045.jpg'
const FILENAME_CORRECT = Date.parse('2024-03-10T19:30:45')

/*
 * A photo whose date could only ever have come from the file's own stat times.
 * Those are not in the database, so the repair has nothing to recompute from
 * and must leave the row exactly as it found it rather than inventing a date.
 */
const STAT_ONLY_INSTANT = Date.parse('2019-07-04T11:00:00Z')

type SeededMetadata = {
  metaKey: string
  metaValue: string
  metadataFormat?: string
}

type SeededPhoto = {
  photoId: string
  fileName: string
  storedInstant: number
  metadata: SeededMetadata[]
}

const SEEDS: SeededPhoto[] = [
  {
    photoId: 'd1e2f3a4-0001-4aaa-8000-000000000001',
    fileName: 'paris.jpg',
    storedInstant: PARIS_SKEWED,
    metadata: [{ metaKey: 'DateTimeOriginal', metaValue: PARIS_EXIF }],
  },
  {
    photoId: 'd1e2f3a4-0002-4aaa-8000-000000000002',
    fileName: 'kathmandu.jpg',
    storedInstant: KATHMANDU_SKEWED,
    metadata: [{ metaKey: 'CreateDate', metaValue: KATHMANDU_EXIF }],
  },
  {
    photoId: 'd1e2f3a4-0003-4aaa-8000-000000000003',
    fileName: 'gps.jpg',
    storedInstant: GPS_SKEWED,
    metadata: [
      { metaKey: 'GPSDateStamp', metaValue: GPS_DATE_STAMP },
      { metaKey: 'GPSTimeStamp', metaValue: GPS_TIME_STAMP },
    ],
  },
  {
    photoId: 'd1e2f3a4-0004-4aaa-8000-000000000004',
    fileName: 'new-york.jpg',
    storedInstant: NEW_YORK_CORRECT,
    metadata: [{ metaKey: 'DateTimeOriginal', metaValue: NEW_YORK_EXIF }],
  },
  {
    photoId: 'd1e2f3a4-0005-4aaa-8000-000000000005',
    fileName: FILENAME_PHOTO,
    storedInstant: FILENAME_CORRECT,
    metadata: [{ metaKey: 'Make', metaValue: 'Google' }],
  },
  {
    photoId: 'd1e2f3a4-0006-4aaa-8000-000000000006',
    fileName: 'vacation.jpg',
    storedInstant: STAT_ONLY_INSTANT,
    metadata: [{ metaKey: 'Make', metaValue: 'Canon' }],
  },
]

let dbPath: string
let testApp: TestApp
let repaired: Record<string, Photo> = {}
let seededUpdatedAt: Record<string, string> = {}

/**
 * Writes a photo row in the shape the indexer writes it, alongside the raw
 * metadata rows the indexer derived it from.
 */
async function seedPhoto(app: TestApp, seed: SeededPhoto): Promise<Photo> {
  const files: Repository<File> = app.moduleRef.get(getRepositoryToken(File))
  const photos: Repository<Photo> = app.moduleRef.get(getRepositoryToken(Photo))
  const metadata: Repository<PhotoMetadata> = app.moduleRef.get(getRepositoryToken(PhotoMetadata))

  const file = await files.save({
    fileId: `file-${seed.photoId}`,
    absolutePath: path.join('/photos', seed.fileName),
    relativePath: seed.fileName,
    extension: 'jpg',
    app: 'photos',
    mediaType: 'photo',
    size: 1024,
    lastSeen: new Date(),
  })

  const stored = new Date(seed.storedInstant)

  const photo = await photos.save({
    photoId: seed.photoId,
    file,
    takenAt: stored.toString() as unknown as Date,
    timestamp: seed.storedInstant,
    takenOnDay: stored.toDateString(),
  })

  await metadata.save(seed.metadata.map((row) => ({
    photo,
    metadataFormat: row.metadataFormat ?? 'exif',
    metadataType: 'object',
    metaKey: row.metaKey,
    metaValue: row.metaValue,
  })))

  return photo
}

/**
 * Reads every seeded photo back, keyed by the file name it was seeded under.
 */
async function readPhotos(app: TestApp): Promise<Record<string, Photo>> {
  const photos: Repository<Photo> = app.moduleRef.get(getRepositoryToken(Photo))
  const rows = await photos.find({ relations: { file: true } })

  return Object.fromEntries(rows.map((row) => [path.basename(row.file.absolutePath), row]))
}

beforeAll(async () => {
  dbPath = path.join(os.tmpdir(), `cardinal-photo-date-repair-${process.pid}-${Date.now()}.sqlite3`)

  const seedApp = await createTestApp(dbPath)

  for (const seed of SEEDS) {
    await seedPhoto(seedApp, seed)
  }

  const seededRows = await readPhotos(seedApp)
  seededUpdatedAt = Object.fromEntries(Object.entries(seededRows).map(([name, row]) => [name, String(row.updatedAt)]))

  /*
   * A server upgrading from a pre-fix version has never seen the marker, but
   * this database was just created by the current code, which writes it on the
   * first boot. Dropping it puts the database back into the upgrade shape.
   */
  const options: Repository<Option> = seedApp.moduleRef.get(getRepositoryToken(Option))
  await options.delete({ name: REPAIR_DONE_OPTION })

  await seedApp.app.close()

  testApp = await createTestApp(dbPath)
  repaired = await readPhotos(testApp)
}, 120000)

afterAll(async () => {
  if (testApp) {
    await destroyTestApp(testApp)
  }
}, 60000)

describe('booting a server whose photo dates were skewed by the timezone offset bug', () => {
  it('moves an Exif-dated photo back to the instant its offset describes', () => {
    expect(Date.parse(String(repaired['paris.jpg'].takenAt))).toBe(PARIS_CORRECT)
    expect(Number(repaired['paris.jpg'].timestamp)).toBe(PARIS_CORRECT)
    expect(repaired['paris.jpg'].takenOnDay).toBe(new Date(PARIS_CORRECT).toDateString())
  })

  it('repairs a fractional-hour offset by the full offset', () => {
    expect(Date.parse(String(repaired['kathmandu.jpg'].takenAt))).toBe(KATHMANDU_CORRECT)
    expect(Number(repaired['kathmandu.jpg'].timestamp)).toBe(KATHMANDU_CORRECT)
    expect(repaired['kathmandu.jpg'].takenOnDay).toBe(new Date(KATHMANDU_CORRECT).toDateString())
  })

  it('repairs a photo dated from its GPS tags', () => {
    expect(Date.parse(String(repaired['gps.jpg'].takenAt))).toBe(GPS_CORRECT)
    expect(Number(repaired['gps.jpg'].timestamp)).toBe(GPS_CORRECT)
    expect(repaired['gps.jpg'].takenOnDay).toBe(new Date(GPS_CORRECT).toDateString())
  })

  it('records that the repair has run', async () => {
    const options: Repository<Option> = testApp.moduleRef.get(getRepositoryToken(Option))

    expect(await options.findOneBy({ name: REPAIR_DONE_OPTION })).toBeTruthy()
  })
})

describe('photos the timezone offset bug never touched', () => {
  it('leaves a photo dated at a negative offset alone', () => {
    expect(Date.parse(String(repaired['new-york.jpg'].takenAt))).toBe(NEW_YORK_CORRECT)
    expect(Number(repaired['new-york.jpg'].timestamp)).toBe(NEW_YORK_CORRECT)
    expect(repaired['new-york.jpg'].takenOnDay).toBe(new Date(NEW_YORK_CORRECT).toDateString())
    expect(String(repaired['new-york.jpg'].updatedAt)).toBe(seededUpdatedAt['new-york.jpg'])
  })

  it('leaves a photo dated from its file name alone', () => {
    expect(Number(repaired[FILENAME_PHOTO].timestamp)).toBe(FILENAME_CORRECT)
    expect(repaired[FILENAME_PHOTO].takenOnDay).toBe(new Date(FILENAME_CORRECT).toDateString())
    expect(String(repaired[FILENAME_PHOTO].updatedAt)).toBe(seededUpdatedAt[FILENAME_PHOTO])
  })

  it('leaves a photo whose date could only have come from the file system alone', () => {
    expect(Number(repaired['vacation.jpg'].timestamp)).toBe(STAT_ONLY_INSTANT)
    expect(repaired['vacation.jpg'].takenOnDay).toBe(new Date(STAT_ONLY_INSTANT).toDateString())
    expect(String(repaired['vacation.jpg'].updatedAt)).toBe(seededUpdatedAt['vacation.jpg'])
  })
})

describe('booting again once the repair has run', () => {
  let rebooted: Record<string, Photo>

  beforeAll(async () => {
    const photos: Repository<Photo> = testApp.moduleRef.get(getRepositoryToken(Photo))
    const skewed = new Date(PARIS_SKEWED)

    await photos.update({ photoId: SEEDS[0].photoId }, {
      takenAt: skewed.toString() as unknown as Date,
      timestamp: PARIS_SKEWED,
      takenOnDay: skewed.toDateString(),
    })

    await testApp.app.close()

    testApp = await createTestApp(dbPath)
    rebooted = await readPhotos(testApp)
  }, 120000)

  it('does not repair anything a second time', () => {
    expect(Date.parse(String(rebooted['paris.jpg'].takenAt))).toBe(PARIS_SKEWED)
    expect(Number(rebooted['paris.jpg'].timestamp)).toBe(PARIS_SKEWED)
  })
})
