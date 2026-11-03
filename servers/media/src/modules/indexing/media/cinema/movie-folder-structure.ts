import * as path from 'path'

import { CinemaNameReason, CinemaVideoRole } from '../../../cinema/enums'
import { CinemaIds, CinemaNameNote, MovieNameParts, MovieResolution } from './types'
import { movieIdentityKey, normalize } from './identity-key'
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

// Release tags that are never a title word, in any case: resolution, source, video codec, HDR, audio
const RELEASE_TAG = /^(?:\d{3,4}[pi]|[48]k|blu-?ray|bdrip|brrip|bdremux|remux|web-?dl|web-?rip|hdtv|dvd-?rip|dvdscr|hdrip|x26[45]|h\.?26[45]|hevc|xvid|divx|av1|10-?bit|8-?bit|hdr10(?:\+|plus)?|dovi|truehd|atmos|dts(?:-?(?:hd|x|es))?|e?ac-?3|aac\d?(?:\.\d)?|ddp?\d?(?:\.\d)?|flac|lpcm)$/i

// Release tags that are also ordinary words, so they only count in capitals: `WEB`, not Charlotte's `Web`
const RELEASE_TAG_UPPERCASE = /^(?:WEB|UHD|HDR|SDR|HLG|DV|AVC|MA|PROPER|REPACK|LIMITED|INTERNAL|MULTI|AMZN|NF|DSNP|HMAX|ATVP)$/

// Edition words that are rarely a title's last word, so they can claim the weak ones beside them
const EDITION_WORD = /^(?:extended|uncut|unrated|uncensored|remastered|restored|imax|theatrical|director'?s|collector'?s|criterion)$/i

// Edition words that are only an edition beside a strong one: `Extended Edition`, but `The Final Cut`
const EDITION_WORD_WEAK = /^(?:edition|cut|version|special|ultimate|final|anniversary|\d+(?:st|nd|rd|th))$/i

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
 * allowed anywhere. A name with no `(Year)` is then read as a scene-style
 * release name, unless `releaseNames` is false (show folders, for now). A name
 * that fits neither still produces a movie; the notes say what the indexer
 * could not read.
 */
export function parseMovieName(stem: string, options: { releaseNames?: boolean } = {}): MovieNameParts {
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

  if (year === null && options.releaseNames !== false) {
    const release = parseReleaseName(working)

    if (release) {
      return {
        ...release,
        ids,
        ...(versionLabel && { versionLabel }),
      }
    }
  }

  if (year === null) {
    notes.push({ kind: 'suspect', reason: CinemaNameReason.NO_YEAR })
  }

  let edition: string | undefined
  let partNumber: number | undefined

  if (rest.trim() && !rest.startsWith(' - ')) {
    const words = rest.trim().split(' ').filter((word) => /[\p{L}\p{N}]/u.test(word))
    const firstTag = words.findIndex(isReleaseTag)

    if (firstTag !== -1) {
      const before = words.slice(0, firstTag)
      const isEdition = before.some((word) => EDITION_WORD.test(word) || EDITION_WORD_WEAK.test(word))

      return {
        title: title || working,
        year,
        ids,
        ...(isEdition && { edition: before.join(' ') }),
        ...(versionLabel && { versionLabel }),
        releaseName: true,
        notes,
      }
    }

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

type ReleaseToken = { text: string, start: number, end: number }

/**
 * Parses a scene-style release name: `Title.Year.Edition.Tags-GROUP`, with dots,
 * underscores or spaces between the words. Returns null when the name is not one,
 * which is a name with spaces and no release tag in it.
 *
 * The year is the last plausible bare year before the first tag, and never the
 * first word, so `1917.2019` and `Blade.Runner.2049.2017` keep their numbers.
 */
function parseReleaseName(name: string): Omit<MovieNameParts, 'ids'> | null {
  const dotted = !/\s/.test(name) && /[^._][._][^._]/.test(name)
  const tokens: ReleaseToken[] = [...name.matchAll(dotted ? /[^._]+/g : /\S+/g)]
    .map((match) => ({ text: match[0], start: match.index, end: match.index + match[0].length }))
    .filter((token) => /[\p{L}\p{N}]/u.test(token.text))

  let firstTag = tokens.findIndex((token) => isReleaseTag(token.text))

  if (firstTag === -1) {
    if (!dotted) {
      return null
    }
    firstTag = tokens.length
  }

  let yearIndex = -1

  for (let index = firstTag - 1; index > 0; index--) {
    const digits = /^[([]?(\d{4})[)\]]?$/.exec(tokens[index].text)
    if (digits && isPlausibleYear(digits[1])) {
      yearIndex = index
      break
    }
  }

  const titleEnd = peelEdition(tokens, yearIndex === -1 ? firstTag : yearIndex)
  const editionTokens = tokens.slice(titleEnd, yearIndex === -1 ? firstTag : yearIndex)
  const afterYear = yearIndex === -1 ? [] : tokens.slice(yearIndex + 1, firstTag)

  if (afterYear.some((token) => EDITION_WORD.test(token.text) || EDITION_WORD_WEAK.test(token.text))) {
    editionTokens.push(...afterYear)
  }

  const titleTokens = tokens.slice(0, titleEnd)

  if (!titleTokens.length) {
    return null
  }

  const title = dotted
    ? joinDottedWords(titleTokens.map((token) => token.text))
    : name.slice(0, titleTokens[titleTokens.length - 1].end).replace(/[\s\-–:,]+$/, '')
  const edition = editionTokens.map((token) => token.text).join(' ')
  const year = yearIndex === -1 ? null : Number(/\d{4}/.exec(tokens[yearIndex].text)[0])

  return {
    title,
    year,
    ...(edition && { edition }),
    releaseName: true,
    notes: year === null ? [{ kind: 'suspect', reason: CinemaNameReason.NO_YEAR }] : [],
  }
}

function isReleaseTag(token: string): boolean {
  const withoutGroup = token.replace(/-[^-]+$/, '')
  return [token, withoutGroup].some((value) => RELEASE_TAG.test(value) || RELEASE_TAG_UPPERCASE.test(value))
}

/**
 * Returns where the title ends once the edition words at its end are taken off.
 * A run of weak words alone stays in the title, and the title is never emptied.
 */
function peelEdition(tokens: ReleaseToken[], end: number): number {
  let start = end
  let strong = false

  while (start > 1) {
    const word = tokens[start - 1].text
    if (EDITION_WORD.test(word)) {
      strong = true
    } else if (!EDITION_WORD_WEAK.test(word)) {
      break
    }
    start--
  }

  return strong ? start : end
}

/**
 * Joins dotted words with spaces, keeping runs of single letters as an
 * acronym: `A.I.Artificial.Intelligence` reads `A.I. Artificial Intelligence`.
 */
function joinDottedWords(words: string[]): string {
  const parts: string[] = []
  let letters: string[] = []

  const flush = () => {
    if (letters.length > 1) {
      parts.push(`${letters.join('.')}.`)
    } else {
      parts.push(...letters)
    }
    letters = []
  }

  for (const word of words) {
    if (/^\p{L}$/u.test(word)) {
      letters.push(word)
    } else {
      flush()
      parts.push(word)
    }
  }
  flush()

  return parts.join(' ')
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

  const sameTitle = normalize(fromFile.title) === normalize(fromFolder.title)

  let identity = fromFile
  let movieFolder: string | null = null

  if (atLibraryRoot) {
    identity = fromFile
  } else if (movieKey(fromFile) === movieKey(fromFolder)) {
    identity = fromFolder
    movieFolder = parent
  } else if (sameTitle && fromFolder.year === null && fromFile.year !== null) {
    identity = {
      ...fromFolder,
      year: fromFile.year,
      ids: { ...fromFile.ids, ...fromFolder.ids },
      notes: fromFolder.notes.filter((note) => note.reason !== CinemaNameReason.NO_YEAR),
    }
    movieFolder = parent
  } else if (fromFolder.year !== null && (
    fromFile.year === null
    // A release name rarely spells the title the way the folder does, so only both disagreeing means another movie
    || (fromFile.releaseName && (sameTitle || fromFile.year === fromFolder.year))
  )) {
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
