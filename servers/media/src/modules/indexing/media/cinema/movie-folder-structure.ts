import * as path from 'path'

import { CinemaNameReason, CinemaVideoRole } from '../../../cinema/enums'
import { CinemaIds, CinemaNameNote, MovieNameParts, MovieResolution } from './types'
import { compactTitle, movieIdentityKey, normalize } from './identity-key'
import { extrasFolderType, isExtrasFolder, parseExtraName } from './cinema-extras'
import { isSampleClip } from './sample-clips'
import {
  EDITION_WORD,
  EDITION_WORD_WEAK,
  findReleaseYear,
  isCollectionName,
  isPlausibleYear,
  isReleaseGroupTag,
  isReleaseTag,
  joinReleaseWords,
  peelEdition,
  releaseYear,
  tokenizeRelease,
  yearRangeStart,
} from './release-name'

export { isPlausibleYear }

// Suffix year only: `Title (2019)` and `Title [2019]`, never the `2019 - Title` prefix form
const YEAR_SUFFIX = /\s[([](\d{4})[)\]]/

// `{imdb-tt1856101}`, `{tmdb-603}`, `{tvdb-73244}`, anywhere in the name
const ID_TAG = /\{(imdb|tmdb|tvdb)-([^}]+)\}/gi

// A trailing bracket that is not a year is the version label
const TRAILING_BRACKET = /\s*\[([^\]]+)\]\s*$/

// `Part 1`, `pt2`, `CD-1`, `Disc 2`
const PART_SEGMENT = /^(?:part|pt|cd|disc)[\s-]?(\d{1,3})$/i

// The same markers at the end of a title, `Movie.CD1`
const TRAILING_PART = /[\s._-]*(?:part|pt|cd|disc)[\s-]?\d{1,3}$/i

// The scene's lower-case `group-title` file names: `hd1080-bug-x264`, `tl-speed`
const SCENE_NAME = /^[a-z0-9]+-[^\sA-Z]+$/

// An `S01E05` marker between words, the way an episode's release name carries it
const EPISODE_MARKER = /(?:^|[\s._-])S\d{1,2}E\d{1,3}(?=$|[\s._-])/i

// A sample clip named from the front, `(Sample).Title.2003` or `!Sample`
const LEADING_SAMPLE = /^[^\p{L}\p{N}]*sample\b/iu

const ROMAN_NUMERALS: Record<string, string> = { ii: '2', iii: '3', iv: '4', v: '5', vi: '6', vii: '7', viii: '8', ix: '9', x: '10' }

// Folders a movie folder holds beside its film, which do not make it a grouping folder
const MOVIE_FOLDER_COMPANION = /^(?:samples?|subs|subtitles|artwork|extrafanart|extrathumbs|screens|proof|covers)$/i

/**
 * What a folder holds: the names of the video files directly in it, and of its subfolders.
 */
export type FolderListing = { videos: string[], folders: string[] }

/**
 * Pulls the `{imdb-…}` style tags out of a name and returns the name without them.
 */
export function extractIds(value: string): { ids: CinemaIds, remainder: string } {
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
 * release name, unless `releaseNames` is false (show folders, whose release
 * names follow the TV grammar in `parseReleaseFolder` instead). A name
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
    working = working.slice(0, trailing.index).trim()
    if (!isReleaseGroupTag(trailing[1], working)) {
      versionLabel = trailing[1].trim()
    }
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

/**
 * Parses a scene-style release name: `Title.Year.Edition.Tags-GROUP`, with dots,
 * underscores or spaces between the words. Returns null when the name is not one,
 * which is a name with spaces and no release tag in it.
 */
function parseReleaseName(name: string): Omit<MovieNameParts, 'ids'> | null {
  const { dotted, tokens } = tokenizeRelease(name, { mixed: true })

  let firstTag = tokens.findIndex((token) => isReleaseTag(token.text))

  if (firstTag === -1) {
    if (!dotted) {
      return null
    }
    firstTag = tokens.length
  }

  const lastYear = findReleaseYear(tokens, firstTag)
  const rangeStart = lastYear === -1 ? -1 : yearRangeStart(tokens, lastYear)

  if (rangeStart !== -1) {
    const title = joinReleaseWords(name, dotted, tokens.slice(0, rangeStart))
    return { title, year: null, releaseName: true, notes: [{ kind: 'suspect', reason: CinemaNameReason.NO_YEAR }] }
  }

  const yearIndex = lastYear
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

  const edition = editionTokens.map((token) => token.text).join(' ')
  const year = yearIndex === -1 ? null : releaseYear(tokens[yearIndex])

  return {
    title: joinReleaseWords(name, dotted, titleTokens),
    year,
    ...(edition && { edition }),
    releaseName: true,
    notes: year === null ? [{ kind: 'suspect', reason: CinemaNameReason.NO_YEAR }] : [],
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
 * folder belongs to a movie at all. `readFolder` lists the folder a file is in,
 * which is what tells a folder holding one film, whose clean name wins over a
 * release-named file, from a folder holding several. Without it no folder is
 * known to hold one film.
 */
export async function resolveMovie(
  absolutePath: string,
  libraryRoot: string,
  hasFeatureVideo: (movieFolder: string) => boolean | Promise<boolean>,
  readFolder?: (folder: string) => FolderListing | Promise<FolderListing>,
): Promise<MovieResolution> {
  const parent = path.dirname(absolutePath)
  const stem = path.basename(absolutePath, path.extname(absolutePath))
  const root = stripTrailingSeparator(libraryRoot)

  const folderType = extrasFolderType(path.basename(parent))
  const extrasOwner = path.dirname(parent)
  const belongsToAMovie = async () => isInsideLibrary(extrasOwner, root) && await hasFeatureVideo(extrasOwner)

  if (isExtrasFolder(path.basename(parent)) && !await belongsToAMovie()) {
    return {
      role: CinemaVideoRole.UNSORTED,
      identity: parseMovieName(stem),
      movieFolder: null,
      notes: [{ kind: 'unsorted', reason: CinemaNameReason.EXTRAS_FOLDER_HAS_NO_MOVIE }],
    }
  }

  // A `Shorts` or `Trailers` folder beside no movie is an ordinary folder of films, unlike `Extras`
  if (isExtrasFolder(path.basename(parent)) || (folderType && await belongsToAMovie())) {
    const fromMovieFolder = parseMovieName(path.basename(extrasOwner))
    const identity = fromMovieFolder.releaseName
      ? withTitleFolderSpelling(fromMovieFolder, extrasOwner, root)
      : fromMovieFolder
    const { extraType, extraTitle } = parseExtraName(stem, folderType)

    return {
      role: CinemaVideoRole.EXTRA,
      identity,
      movieFolder: extrasOwner,
      extraType,
      extraTitle,
      notes: identity.notes,
    }
  }

  const fromFile = parseMovieName(stem)
  const fromFolder = parseMovieName(path.basename(parent))
  const atLibraryRoot = stripTrailingSeparator(parent) === root
  const listing = atLibraryRoot || !readFolder ? null : await readFolder(parent)
  const films = listing ? filmsIn(listing, parent, root) : null

  const namedByFolder = films === 1
    && isCleanTitleFolder(fromFolder, path.basename(parent))
    && isReleaseNamed(stem, fromFile)
    && (fromFolder.year === null || fromFile.year === null || fromFolder.year === fromFile.year)

  if (!namedByFolder && EPISODE_MARKER.test(stem)) {
    return {
      role: CinemaVideoRole.UNSORTED,
      identity: fromFile,
      movieFolder: null,
      notes: [{ kind: 'unsorted', reason: CinemaNameReason.EPISODE_IN_MOVIES_LIBRARY }],
    }
  }

  let fromParent: MovieNameParts | null = null

  if (namedByFolder && spellsOut(stem, fromFile, fromFolder)) {
    fromParent = { ...fromFile, ids: { ...fromFile.ids, ...fromFolder.ids } }
  } else if (namedByFolder) {
    fromParent = withYearFrom(fromFolder, fromFile)
  } else if (!atLibraryRoot) {
    fromParent = identityFromFolder(fromFile, fromFolder, films !== null && films > 1)
  }

  let identity = fromFile
  let movieFolder: string | null = null

  if (fromParent) {
    identity = fromFolder.releaseName ? withTitleFolderSpelling(fromParent, parent, root) : fromParent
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
 * Applies the title and year of a movie's NFO, which win over the names. A
 * feature whose folder the names left as a grouping folder takes it as its
 * movie folder when the NFO names the same movie the folder does.
 */
export function withNfoIdentity(
  resolution: MovieResolution,
  nfo: { title?: string, year?: number },
  absolutePath: string,
  libraryRoot: string,
): MovieResolution {
  if (resolution.role === CinemaVideoRole.UNSORTED || (!nfo.title && nfo.year === undefined)) {
    return resolution
  }

  const year = nfo.year ?? resolution.identity.year
  const identity: MovieNameParts = {
    ...resolution.identity,
    title: nfo.title ?? resolution.identity.title,
    year,
    notes: year === null ? resolution.identity.notes : resolution.identity.notes.filter((note) => note.reason !== CinemaNameReason.NO_YEAR),
  }

  let movieFolder = resolution.movieFolder
  const parent = path.dirname(absolutePath)

  if (resolution.role === CinemaVideoRole.FEATURE && !movieFolder && isInsideLibrary(parent, stripTrailingSeparator(libraryRoot))) {
    const fromFolder = parseMovieName(path.basename(parent))

    if (namesSameTitle(identity, fromFolder) && (fromFolder.year === null || fromFolder.year === identity.year)) {
      movieFolder = parent
    }
  }

  return { ...resolution, identity, movieFolder, notes: identity.notes }
}

/**
 * The identity the folder a file sits in gives it, or null when the folder
 * names another movie and is only a grouping folder for this one.
 */
function identityFromFolder(fromFile: MovieNameParts, fromFolder: MovieNameParts, holdsSeveralFilms = false): MovieNameParts | null {
  const sameTitle = namesSameTitle(fromFile, fromFolder)

  if (movieKey(fromFile) === movieKey(fromFolder)) {
    return fromFolder
  }

  if (holdsSeveralFilms && !sameTitle) {
    return null
  }

  if (sameTitle && fromFolder.year === null) {
    return withYearFrom(fromFolder, fromFile)
  }

  if (fromFolder.year !== null && (
    fromFile.year === null
    // A release name rarely spells the title the way the folder does, so only both disagreeing means another movie
    || (fromFile.releaseName && (sameTitle || fromFile.year === fromFolder.year))
  )) {
    return fromFolder
  }

  return null
}

/**
 * True for a folder named the way a person names one film: the documented
 * grammar, nothing unreadable after the year, and no word calling it a
 * collection.
 */
function isCleanTitleFolder(parsed: MovieNameParts, name: string): boolean {
  return !parsed.releaseName
    && !parsed.notes.some((note) => note.reason === CinemaNameReason.UNPARSED_NAME)
    && !isCollectionName(name.split(/[\s._]+/))
}

/**
 * True for a file named like a release rather than by a person: a release
 * name or the scene's `group-title` shape, but never `Title (Year)` with
 * release tags after it, whose title was written deliberately.
 */
function isReleaseNamed(stem: string, parsed: MovieNameParts): boolean {
  if (SCENE_NAME.test(stem)) {
    return true
  }

  const { remainder } = extractIds(stem)
  return Boolean(parsed.releaseName) && !findYearSuffix(remainder.replace(/\s+/g, ' ').trim())
}

/**
 * True when a readable release title spells out the film its folder names in
 * short: every folder word is in the release's title or edition, as in
 * `Superman.IV.The.Quest.for.Peace` inside `Superman IV/`. A lower-case or
 * scene-shaped release has lost the title's spelling, and an episode's carries
 * its marker, so neither ever does.
 */
function spellsOut(stem: string, fromFile: MovieNameParts, fromFolder: MovieNameParts): boolean {
  if (SCENE_NAME.test(stem) || EPISODE_MARKER.test(stem) || fromFile.title === fromFile.title.toLowerCase() || namesSameTitle(fromFile, fromFolder)) {
    return false
  }

  const fileWords = new Set(spelledWords(`${fromFile.title} ${fromFile.edition ?? ''} ${fromFile.year ?? ''}`))

  return spelledWords(fromFolder.title).every((word) => fileWords.has(word))
}

/**
 * The words of a title for comparing spellings: normalized, Roman numerals as
 * digits, and a run of single letters as one word, so `A.I.` is `AI`.
 */
function spelledWords(value: string): string[] {
  return normalize(value)
    .replace(/\b[a-z](?: [a-z]\b)+/g, (letters) => letters.replace(/ /g, ''))
    .split(' ')
    .filter(Boolean)
    .map((word) => ROMAN_NUMERALS[word] ?? word)
}

/**
 * How many films a folder holds: its video files, less sample clips, counted
 * by title, so versions and parts of one film are one. A subfolder other than
 * extras, samples, subtitles or artwork makes it a grouping folder, which
 * counts as several.
 */
function filmsIn(listing: FolderListing, folder: string, root: string): number {
  const grouping = listing.folders.some((name) => {
    return !isExtrasFolder(name) && !extrasFolderType(name) && !MOVIE_FOLDER_COMPANION.test(name.trim()) && !/^[.@#]/.test(name)
  })

  if (grouping) {
    return Infinity
  }

  const titles = listing.videos
    .filter((name) => !isSampleClip(path.join(folder, name), root) && !LEADING_SAMPLE.test(name))
    .map((name) => {
      const stem = path.basename(name, path.extname(name))
      const title = parseMovieName(stem).title.replace(TRAILING_PART, '')
      return compactTitle(SCENE_NAME.test(stem) ? title.replace(/^[a-z0-9]+-/, '') : title)
    })

  return new Set(titles).size
}

/**
 * A release folder inside a folder named after the same movie takes that
 * folder's spelling, the way a release-named file takes its own folder's.
 */
function withTitleFolderSpelling(identity: MovieNameParts, releaseFolder: string, root: string): MovieNameParts {
  const titleFolder = path.dirname(releaseFolder)

  if (!isInsideLibrary(titleFolder, root)) {
    return identity
  }

  const fromTitleFolder = parseMovieName(path.basename(titleFolder))
  const yearsAgree = fromTitleFolder.year === null || identity.year === null || fromTitleFolder.year === identity.year

  if (fromTitleFolder.releaseName || !yearsAgree || !namesSameTitle(identity, fromTitleFolder)) {
    return identity
  }

  return withYearFrom(fromTitleFolder, identity)
}

/**
 * True when two names spell the same title, ignoring case, punctuation and
 * spacing. A release title of the scene's `group-title` shape also matches on
 * the part after the group: `halcyon-drdolittle` is `Dr Dolittle`.
 */
function namesSameTitle(release: MovieNameParts, folder: MovieNameParts): boolean {
  const folderTitle = compactTitle(folder.title)

  if (compactTitle(release.title) === folderTitle) {
    return true
  }

  const grouped = release.releaseName || SCENE_NAME.test(release.title) ? /^[^\s-]+-(\S+)$/.exec(release.title) : null
  return Boolean(grouped) && compactTitle(grouped[1]) === folderTitle
}

/**
 * One name's spelling, with the other's year when it has none of its own.
 */
function withYearFrom(spelling: MovieNameParts, other: MovieNameParts): MovieNameParts {
  if (spelling.year !== null || other.year === null) {
    return spelling
  }

  return {
    ...spelling,
    year: other.year,
    ids: { ...other.ids, ...spelling.ids },
    notes: spelling.notes.filter((note) => note.reason !== CinemaNameReason.NO_YEAR),
  }
}

/**
 * True for a folder below the library root, never the root itself.
 */
function isInsideLibrary(folder: string, root: string): boolean {
  return stripTrailingSeparator(folder) !== root && folder.startsWith(root)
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
