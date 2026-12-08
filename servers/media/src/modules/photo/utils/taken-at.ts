import { PhotoMetadata } from '../photo-metadata.entity'

import { getDateFromGPSFormat } from '../../../utils/gps'
import { sanitizeDateString } from '../../../utils/date'

export type PhotoMetadataValue = Partial<Pick<PhotoMetadata, 'metaKey' | 'metaValue'>>

export type TakenAtSources = {
  googlePhotosMetadata: PhotoMetadataValue[]
  exifMetadata: PhotoMetadataValue[]
  /** The date the file name spells out, if it spells out one. */
  dateFromFilePath?: string | null
  /** Stat times of the file on disk, which a caller working from the database alone does not have. */
  fileCreatedAt?: string | null
  fileModifiedAt?: string | null
}

/**
 * Finds the first metadata instance, from all metadata sources, whose key is
 * one of the given keys and has a truthy value, and returns that value, else
 * returns null.
 */
export function findFirstMetadataValue(
  googlePhotosMetadata: PhotoMetadataValue[],
  exifMetadata: PhotoMetadataValue[],
  keys: string[],
): string | null {
  const lookingFor = keys.map((key: string) => key.toLowerCase())
  const hasValue = (meta: PhotoMetadataValue) => lookingFor.includes(meta.metaKey?.toLowerCase()) && !!meta?.metaValue

  // Priority 1: the Google Photos metadata. Priority 2: the Exif metadata.
  const matched = googlePhotosMetadata.find(hasValue) || exifMetadata.find(hasValue)

  return matched?.metaValue || null
}

/**
 * Walks every source that can date a photo, in priority order, and returns the
 * first raw date string one of them yields.
 *
 * The file system sources are optional because they are the one input that
 * cannot be recovered from the database: a caller holding only the stored
 * metadata leaves them unset, and a photo that was dated from them alone
 * resolves to null rather than to a date built from something else.
 *
 * Update these docs after updating this function: https://cardinalapps.io/guides/cardinal-media-server/indexing/photos#determining-the-time-a-photo-was-taken
 */
export function findTakenAtCandidate(sources: TakenAtSources): string | null {
  const find = (...keys: string[]): string => findFirstMetadataValue(sources.googlePhotosMetadata, sources.exifMetadata, keys)

  // 1. Try and find creation time.
  // From Google Photos JSON
  let found = find('photoTakenTime.formatted')
  // From Exif
  if (!found) found = find('createdate', 'datetimeoriginal')
  // From GPS in Exif
  if (!found) found = getDateFromGPSFormat(find('gpsdatestamp'), find('gpstimestamp'))?.toString()
  // From file path
  if (!found) found = sources.dateFromFilePath

  // 2. Fall back to modified time.
  // From file info
  if (!found) found = find('modifydate')
  if (!found) found = find('creationTime.formatted')
  if (!found) found = sources.fileCreatedAt
  if (!found) found = sources.fileModifiedAt

  return found || null
}

/**
 * Turns a raw date string from findTakenAtCandidate() into the instant to
 * store, or null when there is nothing parseable in it.
 */
export function parseTakenAt(candidate: string | null): Date | null {
  const sanitized = typeof candidate === 'string' ? sanitizeDateString(candidate) : null

  if (!sanitized || isNaN(Date.parse(sanitized))) {
    return null
  }

  return new Date(sanitized)
}
