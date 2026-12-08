import * as path from 'path'

import { MusicFileSystemStructureMetadata } from '../../types'

/**
 * Search the start of the string for a release year.
 *
 * Examples:
 *
 *   [2018] Album name
 *   (2018) Album name
 *   2018 Album name
 *   2018-Album name
 *   01 Track name
 *   [20] Track name
 *   (20) Track name
 *   (20)-Track name
 *   20 - Track name
 *   20 -Track name
 */
export const MATCH_NUMBER_PREFIX = /^(\[?|\(?)\d+(\]?|\)?)\s?( |-)\s?/i

/**
 * Search the start of the string for a track and optional disc number.
 *
 * Examples:
 *
 *   9 Psychopomp.mp3
 *   (09)-Psychopomp.mp3
 *   1-04 - The Great Debate.flac
 */
export const MATCH_TRACK_AND_DISC_PREFIX = /^[[|()]?([0-9]+)[-_]?([0-9]*)/

/**
 * Many music file names start with something like this to indicate track and
 * disc numbers:
 *
 *   1 - song.mp3
 *   01 - song.mp3
 *   1-1 - song.mp3
 *   02-4 - song.mp3
 *
 * This function takes a file name and returns the parsed track and disc number.
 */
export function getTrackAndDiscNumberFromFileName(fileName: string): { track: number | null, disc: number | null } {
  const result = { track: null, disc: null }
  const trackAndDiscMatch = MATCH_TRACK_AND_DISC_PREFIX.exec(fileName)

  if (!trackAndDiscMatch || !trackAndDiscMatch.length) {
    return result
  }

  const hasBothTrackAndDisc = trackAndDiscMatch[1] && trackAndDiscMatch[2]

  if (hasBothTrackAndDisc) {
    return {
      disc: Number(trackAndDiscMatch[1]),
      track: Number(trackAndDiscMatch[2]),
    }
  } else {
    return {
      disc: null,
      track: Number(trackAndDiscMatch[1]),
    }
  }
}

/**
 * A disc marker anywhere in a name: `Disc 2`, `CD2`, `disk-2`.
 */
const MATCH_DISC_MARKER = /\b(?:disc|disk|cd)[\s._#-]*(\d{1,3})\b/i

const DISC_NUMBER_WORDS = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten']

const DISC_NUMBER = `(\\d{1,3}|${DISC_NUMBER_WORDS.join('|')})`

/*
  A disc marker that ends a longer name, optionally bracketed, after a dash, colon or comma, and optionally followed
  by "of N": `Album (CD1)`, `Album - Disc 2`, `Album [Disc 1 of 2]`, `Album CD2`, `Album (Disc Two)`.
*/
const MATCH_TRAILING_DISC_MARKER = new RegExp(
  `^(.*?\\S)\\s*(?:[-–—:,]\\s*)?[([]?\\s*\\b(?:disc|disk|cd)[\\s._#-]*${DISC_NUMBER}(?:\\s*(?:of|\\/)\\s*${DISC_NUMBER})?\\s*[)\\]]?\\s*$`,
  'i',
)

/**
 * Splits a disc marker off the end of an album title or release folder name, so every disc of a
 * multi-disc release shares one release. A name that is only a marker is left alone.
 */
export function splitDiscMarker(name: string): { name: string, disc: number | null } {
  const match = MATCH_TRAILING_DISC_MARKER.exec(name)

  if (!match) {
    return { name, disc: null }
  }

  const word = DISC_NUMBER_WORDS.indexOf(match[2].toLowerCase())

  return { name: match[1].replace(/[\s,:–—-]+$/, ''), disc: word === -1 ? Number(match[2]) : word + 1 }
}

/*
  How a file's parent folder carries a disc marker. 'disc' is a disc folder inside the release
  folder (`CD 2`, or `Album (Disc 2)` inside `Album [FLAC]`), and 'release' is the release folder
  itself with the marker appended (`Artist/Album (Disc 2)`).
*/
function discFolderKind(filePath: string): 'disc' | 'release' | null {
  const [grandparent, parent] = filePath.split(path.sep).slice(-3, -1)

  if (!parent || !MATCH_DISC_MARKER.test(parent)) {
    return null
  }

  const { name, disc } = splitDiscMarker(parent)

  if (disc === null || !grandparent) {
    return 'disc'
  }

  return grandparent.toLowerCase().startsWith(name.toLowerCase()) ? 'disc' : 'release'
}

/**
 * The folder that names the release, with any disc marker already removed.
 */
function findReleaseFolderName(filePath: string): string | undefined {
  const kind = discFolderKind(filePath)

  if (kind === 'disc') {
    return filePath.split(path.sep).slice(-3, -2)[0]
  }

  const parent = filePath.split(path.sep).slice(-2, -1)[0]

  return kind === 'release' ? splitDiscMarker(parent).name : parent
}

/**
 * The folder that holds a release, with disc folders folded into it: `/Artist/Album` for both
 * `/Artist/Album/CD 2/01 Song.flac` and `/Artist/Album (Disc 2)/01 Song.flac`. Empty for a file in the library root.
 */
export function findReleaseFolder(relativePath: string): string {
  const folders = relativePath.split(path.sep).slice(0, -1)
  const kind = discFolderKind(relativePath)

  if (kind === 'disc') {
    return folders.slice(0, -1).join(path.sep)
  }

  if (kind === 'release') {
    return [...folders.slice(0, -1), splitDiscMarker(folders[folders.length - 1]).name].join(path.sep)
  }

  return folders.join(path.sep)
}

/**
 * Looks for the disc number in the folder structure.
 */
export function findDiscNumberInFolderStructure(filePath: string): number | null {
  const potentialDiscPart = filePath.split(path.sep).slice(-2, -1)[0] ?? ''
  const marker = MATCH_DISC_MARKER.exec(potentialDiscPart)

  if (!marker) {
    return null
  }

  return Number(marker[1])
}

/**
 * Looks for the artist name in the folder structure.
 */
export function findArtistNameInFolderStructure(filePath: string): string | null {
  const artistNamePart = discFolderKind(filePath) === 'disc'
    ? filePath.split(path.sep).slice(-4, -3)[0]
    : filePath.split(path.sep).slice(-3, -2)[0]

  if (!artistNamePart) {
    return null
  }

  return artistNamePart
}

/**
 * Looks for the release year in the folder structure.
 */
export function findReleaseYearInFolderStructure(filePath: string): number | null {
  const releaseNamePart = findReleaseFolderName(filePath)

  if (!releaseNamePart) {
    return null
  }

  const matched = MATCH_NUMBER_PREFIX.exec(releaseNamePart)
  let releaseYear = null

  if (matched) {
    const matchNumbers = /\d+/g
    const matchedNumbers = matchNumbers.exec(matched[0])
    releaseYear = Number(matchedNumbers[0])
  }

  return releaseYear
}

/**
 * Looks for the release name in the folder structure.
 */
export function findReleaseNameInFolderStructure(filePath: string): string | null {
  const releaseNamePart = findReleaseFolderName(filePath)

  if (!releaseNamePart) {
    return null
  }

  const releaseYear = MATCH_NUMBER_PREFIX.exec(releaseNamePart)

  if (releaseYear) {
    return releaseNamePart.replace(releaseYear[0], '')
  }

  return releaseNamePart
}

/**
 * Looks for the track number in the folder structure.
 *
 * https://help.cardinalapps.io/guides/cardinal-media-server/indexing/music#track-file-structure
 */
export function findTrackNumberInFolderStructure(filePath: string): number | null {
  const fileName = filePath.split(path.sep).pop()
  const withoutExtension = fileName.split('.')?.[0]

  if (!withoutExtension) {
    return null
  }

  const trackAndDisc = getTrackAndDiscNumberFromFileName(fileName)

  return trackAndDisc.track
}

/**
 * Looks for the track name in the folder structure.
 */
export function findTrackNameInFolderStructure(filePath: string): string | null {
  const fileName = filePath.split(path.sep).pop()
  const withoutExtension = fileName.split('.')?.[0]

  if (!withoutExtension) {
    return null
  }

  const trackNumber = MATCH_NUMBER_PREFIX.exec(withoutExtension)

  if (trackNumber) {
    return withoutExtension.replace(trackNumber[0], '')
  }

  return withoutExtension
}

/**
 * Given a file path, this will try and figure out metadata based on the
 * folder and file structure.
 */
export function findFolderStructureMetadata(absoluteFilePath: string): MusicFileSystemStructureMetadata {
  const trackNumber = findTrackNumberInFolderStructure(absoluteFilePath)
  const trackName = findTrackNameInFolderStructure(absoluteFilePath)
  const releaseName = findReleaseNameInFolderStructure(absoluteFilePath)
  const releaseYear = findReleaseYearInFolderStructure(absoluteFilePath)
  const artistName = findArtistNameInFolderStructure(absoluteFilePath)
  const discNumber = findDiscNumberInFolderStructure(absoluteFilePath)
  return {
    ...(trackName && { trackName }),
    ...(trackNumber && { trackNumber }),
    ...(releaseName && { releaseName }),
    ...(releaseYear && { releaseYear }),
    ...(artistName && { artistName }),
    ...(discNumber && { discNumber }),
  }
}
