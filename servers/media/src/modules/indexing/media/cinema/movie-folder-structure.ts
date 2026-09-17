import * as path from 'path'

import { CinemaNameReason, CinemaVideoRole } from '../../../cinema/enums'
import { CinemaIds, CinemaNameNote, MovieNameParts, MovieResolution } from './types'
import { movieIdentityKey } from './identity-key'
import { isExtrasFolder, parseExtraName } from './cinema-extras'

// The first film year, and far enough ahead to cover anything a user can hold
const EARLIEST_YEAR = 1888
const FUTURE_YEARS = 2

// Suffix year only: `Title (2019)` and `Title [2019]`, never the `2019 - Title` prefix form
const YEAR_SUFFIX = /\s[([](\d{4})[)\]]/

// `{imdb-tt1856101}`, `{tmdb-603}`, `{tvdb-73244}`, anywhere in the name
const ID_TAG = /\{(imdb|tmdb|tvdb)-([^}]+)\}/gi

// A trailing bracket that is not a year is the version label
const TRAILING_BRACKET = /\s*\[([^\]]+)\]\s*$/

// `Part 1`, `pt2`, `CD-1`, `Disc 2`
const PART_SEGMENT = /^(?:part|pt|cd|disc)[\s-]?(\d{1,3})$/i

/**
 * True when a four digit number is inside the range the grammar accepts as a
 * release year. Everything outside it (`[2160]`) is a version label.
 */
export function isPlausibleYear(value: string | number): boolean {
  const year = Number(value)
  if (!Number.isInteger(year)) {
    return false
  }
  return year >= EARLIEST_YEAR && year <= new Date().getFullYear() + FUTURE_YEARS
}

/**
 * Pulls the `{imdb-…}` style tags out of a name and returns the name without them.
 */
function extractIds(value: string): { ids: CinemaIds, remainder: string } {
  const ids: CinemaIds = {}
  const remainder = value.replace(ID_TAG, (_match, provider: string, id: string) => {
    ids[provider.toLowerCase() as keyof CinemaIds] = id.trim()
    return ' '
  })
  return { ids, remainder }
}

/**
 * Parses a movie folder name or file stem into its documented parts.
 *
 * `Title (Year) - Edition - Part N [Version]`, with brace identifier tags
 * allowed anywhere. A name that does not fit still produces a movie; the notes
 * say what the indexer could not read.
 */
export function parseMovieName(stem: string): MovieNameParts {
  const notes: CinemaNameNote[] = []
  const { ids, remainder } = extractIds((stem ?? '').trim())

  let working = remainder.replace(/\s+/g, ' ').trim()
  let versionLabel: string | undefined

  const trailing = TRAILING_BRACKET.exec(working)
  if (trailing && !isPlausibleYear(trailing[1])) {
    versionLabel = trailing[1].trim()
    working = working.slice(0, trailing.index).trim()
  }

  let title = working
  let year: number | null = null
  let rest = ''

  const yearMatch = findYearSuffix(working)
  if (yearMatch) {
    title = working.slice(0, yearMatch.index).trim()
    year = yearMatch.year
    rest = working.slice(yearMatch.index + yearMatch.length)
  }

  if (year === null) {
    notes.push({ kind: 'suspect', reason: CinemaNameReason.NO_YEAR })
  }

  let edition: string | undefined
  let partNumber: number | undefined

  if (rest.trim() && !rest.startsWith(' - ')) {
    notes.push({ kind: 'suspect', reason: CinemaNameReason.UNPARSED_NAME })
  }

  for (const segment of rest.split(' - ').map((part) => part.trim()).filter(Boolean)) {
    const part = PART_SEGMENT.exec(segment)
    if (part) {
      partNumber = Number(part[1])
    } else if (!edition) {
      edition = segment
    }
  }

  return {
    title: title || working,
    year,
    ids,
    ...(edition && { edition }),
    ...(partNumber !== undefined && { partNumber }),
    ...(versionLabel && { versionLabel }),
    notes,
  }
}

/**
 * Finds the first plausible suffix year in a name, skipping bracketed numbers
 * that fall outside the year range.
 */
function findYearSuffix(value: string): { index: number, length: number, year: number } | null {
  let offset = 0

  while (offset < value.length) {
    const match = YEAR_SUFFIX.exec(value.slice(offset))
    if (!match) {
      return null
    }
    if (isPlausibleYear(match[1])) {
      return { index: offset + match.index, length: match[0].length, year: Number(match[1]) }
    }
    offset += match.index + match[0].length
  }

  return null
}

/**
 * The key two movie files must share to be treated as the same movie.
 */
export function movieKey(parts: MovieNameParts): string {
  return movieIdentityKey(parts.title, parts.year)
}

/**
 * Resolves one movie file to a movie identity, a role and the folder the
 * artwork job should look in.
 *
 * `hasFeatureVideo` answers whether a movie folder holds a feature video in
 * this run or already in the index, which is what decides whether an `Extras`
 * folder belongs to a movie at all.
 */
export async function resolveMovie(
  absolutePath: string,
  libraryRoot: string,
  hasFeatureVideo: (movieFolder: string) => boolean | Promise<boolean>,
): Promise<MovieResolution> {
  const parent = path.dirname(absolutePath)
  const stem = path.basename(absolutePath, path.extname(absolutePath))
  const root = stripTrailingSeparator(libraryRoot)

  if (isExtrasFolder(path.basename(parent))) {
    const movieFolder = path.dirname(parent)
    const insideLibrary = stripTrailingSeparator(movieFolder) !== root && movieFolder.startsWith(root)
    const belongsToAMovie = insideLibrary && await hasFeatureVideo(movieFolder)

    if (!belongsToAMovie) {
      return {
        role: CinemaVideoRole.UNSORTED,
        identity: parseMovieName(stem),
        movieFolder: null,
        notes: [{ kind: 'unsorted', reason: CinemaNameReason.EXTRAS_FOLDER_HAS_NO_MOVIE }],
      }
    }

    const identity = parseMovieName(path.basename(movieFolder))
    const { extraType, extraTitle } = parseExtraName(stem)

    return {
      role: CinemaVideoRole.EXTRA,
      identity,
      movieFolder,
      extraType,
      extraTitle,
      notes: identity.notes,
    }
  }

  const fromFile = parseMovieName(stem)
  const fromFolder = parseMovieName(path.basename(parent))
  const atLibraryRoot = stripTrailingSeparator(parent) === root

  let identity = fromFile
  let movieFolder: string | null = null

  if (atLibraryRoot) {
    identity = fromFile
  } else if (movieKey(fromFile) === movieKey(fromFolder)) {
    identity = fromFolder
    movieFolder = parent
  } else if (fromFile.year === null && fromFolder.year !== null) {
    identity = fromFolder
    movieFolder = parent
  }

  return {
    role: CinemaVideoRole.FEATURE,
    identity,
    movieFolder,
    ...(fromFile.edition && { edition: fromFile.edition }),
    ...(fromFile.partNumber !== undefined && { partNumber: fromFile.partNumber }),
    ...(fromFile.versionLabel && { versionLabel: fromFile.versionLabel }),
    notes: identity.notes,
  }
}

/**
 * Library roots arrive with and without a trailing separator depending on how
 * the user wrote the environment variable.
 */
function stripTrailingSeparator(value: string): string {
  if (!value) {
    return ''
  }
  return value.length > 1 && value.endsWith(path.sep) ? value.slice(0, -1) : value
}

/**
 * The version label shown when the file name does not carry one in brackets.
 * HDR is only ever appended when the probe actually reported a format.
 */
export function deriveVersionLabel(height?: number | null, hdrFormat?: string | null, width?: number | null): string | undefined {
  if (!height && !width) {
    return undefined
  }

  /*
    Widescreen films are stored cropped (1920x800 for a 2.40:1 release), so the height alone
    would call a 1080p encode "720p". The wider of the two axes decides, each against its
    own 16:9 threshold.
  */
  const rows = Math.max(height ?? 0, Math.round((width ?? 0) * 9 / 16))

  let resolution: string

  if (rows >= 4000) {
    resolution = '4320p'
  } else if (rows >= 2000) {
    resolution = '2160p'
  } else if (rows >= 1400) {
    resolution = '1440p'
  } else if (rows >= 900) {
    resolution = '1080p'
  } else if (rows >= 600) {
    resolution = '720p'
  } else if (rows >= 400) {
    resolution = '480p'
  } else {
    resolution = `${height || rows}p`
  }

  return hdrFormat ? `${resolution} ${hdrFormat}` : resolution
}
