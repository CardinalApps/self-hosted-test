import * as path from 'path'

import { CinemaExtraType, CinemaNameReason, CinemaVideoRole } from '../../../cinema/enums'
import { CinemaNameNote, EpisodeNameParts, EpisodeResolution, MovieNameParts } from './types'
import { compactTitle } from './identity-key'
import { extractIds, parseMovieName } from './movie-folder-structure'
import { extrasFolderType, isExtrasFolder, parseExtraName } from './cinema-extras'
import { findReleaseYear, isReleaseGroupTag, isReleaseTag, joinReleaseWords, releaseYear, tokenizeRelease } from './release-name'

// `Season 1`, `Season 01`, `Season-1`, `Season 0`
const SEASON_WORD_FOLDER = /^season[\s-]?(\d{1,4})$/i

// `S01`, `s1`, but never `S01E05`
const SEASON_SHORT_FOLDER = /^s[\s-]?(\d{1,4})$/i

// `S01E05`, `s1e5`, `S01E05-E06`, `S01E05 - E06`, `S01E05E06`, `S01E05-06`, but `S05E37 - 20,000 Patties` is no range
const SE_MARKER = /s(\d{1,4})[ ._-]?e(\d{1,4})(?:(?:-e?|[ ]?-[ ]?e|e)(\d{1,4}))?/gi

/*
  `1x05`, `12x05-06`. The season is capped at two digits so that a stray
  resolution in a name (`1920x1080`) is never read as season 1920.
*/
const NX_MARKER = /(?<![\dx])(\d{1,2})x(\d{1,3})(?:-x?(\d{1,3}))?/gi

// A trailing bracket on an episode file is a version label, unless it is the release group's tag
const TRAILING_BRACKET = /\s*\[([^\]]+)\]\s*$/

// A season pack's season word: `S01`, `s1`, or the range `S01-S05`, which is no one season
const SEASON_TOKEN = /^s(\d{1,4})(?:-s?(\d{1,4}))?$/i

// A folder of films inside a show, which the TV library leaves out, as Plex does
const MOVIES_FOLDER = /^(?:movies?|films?)$/i

// `Complete Series`, `Complete Collection`, `Complete Seasons`, `Complete Box Set`
const COMPLETE_WORD = /^complete$/i
const PACK_WORD = /^(?:series|collection|seasons?|box(?:set)?|pack)$/i

type MarkerCandidate = {
  index: number,
  end: number,
  season: number,
  episode: number,
  endEpisode?: number,
}

/**
 * Reads a season folder name. `Specials` is season 0; `1` and `Series 1` are
 * not season folders at all, which makes them the show folder instead.
 */
export function parseSeasonFolder(name: string): number | null {
  const trimmed = (name ?? '').trim()

  if (/^specials$/i.test(trimmed)) {
    return 0
  }

  const word = SEASON_WORD_FOLDER.exec(trimmed)
  if (word) {
    return Number(word[1])
  }

  const short = SEASON_SHORT_FOLDER.exec(trimmed)
  if (short) {
    return Number(short[1])
  }

  return null
}

/**
 * Reads a folder named like a release: a season pack (`Show.Name.S01.1080p.BluRay`),
 * a pack of the whole show (`Show.Name.Complete.Series.1080p`) or a show folder
 * with release tags (`Show.Name.2008.1080p`). The title is everything before the
 * year, the season word, `Complete` or the first release tag. Returns null for
 * any other name, which includes every documented show and season folder.
 */
export function parseReleaseFolder(name: string): { show: MovieNameParts, season: number | null } | null {
  const { ids, remainder } = extractIds((name ?? '').trim())
  const working = remainder.replace(/\s+/g, ' ').trim()
  const { dotted, tokens } = tokenizeRelease(working)
  const words = tokens.map((token) => token.text)

  let end = -1

  for (let index = 1; index < words.length && end === -1; index++) {
    const word = words[index]

    if (SEASON_TOKEN.test(word) || (/^season$/i.test(word) && /^\d{1,4}$/.test(words[index + 1] ?? ''))) {
      end = index
    } else if (COMPLETE_WORD.test(word) && PACK_WORD.test(words[index + 1] ?? '')) {
      end = index > 1 && /^the$/i.test(words[index - 1]) ? index - 1 : index
    } else if (isReleaseTag(word)) {
      end = index
    }
  }

  if (end === -1) {
    if (!dotted || findReleaseYear(tokens, tokens.length) === -1) {
      return null
    }
    end = tokens.length
  }

  const yearIndex = findReleaseYear(tokens, end)
  const title = joinReleaseWords(working, dotted, tokens.slice(0, yearIndex === -1 ? end : yearIndex))
  const year = yearIndex === -1 ? null : releaseYear(tokens[yearIndex])

  return {
    show: {
      title,
      year,
      ids,
      releaseName: true,
      notes: year === null ? [{ kind: 'suspect', reason: CinemaNameReason.NO_YEAR }] : [],
    },
    season: packSeason(words.slice(end)),
  }
}

/**
 * The one season a pack holds, or null for a pack of several or of the whole show.
 */
function packSeason(words: string[]): number | null {
  for (let index = 0; index < words.length; index++) {
    const short = SEASON_TOKEN.exec(words[index])
    if (short) {
      return short[2] === undefined ? Number(short[1]) : null
    }
    if (/^season$/i.test(words[index]) && /^\d{1,4}$/.test(words[index + 1] ?? '')) {
      return Number(words[index + 1])
    }
  }
  return null
}

/**
 * True when two show names are the same show: the same title, and years that
 * do not contradict each other.
 */
function isSameShow(a: MovieNameParts, b: MovieNameParts): boolean {
  const yearsAgree = a.year === null || b.year === null || a.year === b.year
  return yearsAgree && compactTitle(a.title) === compactTitle(b.title)
}

/**
 * A show folder name, whether it is documented or a release name.
 */
function parseShowFolder(name: string): MovieNameParts {
  return parseReleaseFolder(name)?.show ?? parseMovieName(name, { releaseNames: false })
}

/**
 * A marker only counts when it is delimited: preceded by the start of the name,
 * ` - ` or a dash against it (` -S03E19`), and followed by the end, ` - `, ` [`
 * or `.`.
 */
function isDelimited(stem: string, index: number, end: number): boolean {
  const before = index === 0 || /\s-\s?$/.test(stem.slice(0, index))
  const after = end === stem.length
    || stem.slice(end).startsWith(' - ')
    || stem.slice(end).startsWith(' [')
    || stem.slice(end).startsWith('.')

  return before && after
}

/**
 * The looser rule release names need, `Show.Name.S01E05.1080p` and
 * `Show Name S01E05 Title`: a space, dot or underscore before the marker, and
 * the end or a separator after it. Never at the start of the name, where
 * `S1E1 Podcast` is a show called that.
 */
function isBetweenWords(stem: string, index: number, end: number): boolean {
  return index > 0
    && /[\s._]/.test(stem[index - 1])
    && (end === stem.length || /[\s._\-[(]/.test(stem[end]))
}

/**
 * Collects every delimited (or, when `loose`, between-words) episode marker in
 * a stem, in the order they appear. Only the delimited rule reads `1x05`,
 * because `4x4` and `1920x1080` turn up between ordinary words.
 */
function findMarkers(stem: string, loose: boolean): MarkerCandidate[] {
  const candidates: MarkerCandidate[] = []
  const patterns = loose ? [SE_MARKER] : [SE_MARKER, NX_MARKER]
  const accepts = loose ? isBetweenWords : isDelimited

  for (const pattern of patterns) {
    for (const match of stem.matchAll(pattern)) {
      const index = match.index ?? 0
      const end = index + match[0].length
      if (accepts(stem, index, end)) {
        candidates.push({
          index,
          end,
          season: Number(match[1]),
          episode: Number(match[2]),
          ...(match[3] !== undefined && { endEpisode: Number(match[3]) }),
        })
      }
    }
  }

  return candidates.sort((a, b) => a.index - b.index)
}

/**
 * The episode title in what follows a release name's marker: the words up to
 * the first release tag, `The.Tearing.1080p.WEB-DL` reading `The Tearing`. A
 * spaced title can still have dotted tags glued to it,
 * `That Sinking Feeling.DVDRip.x264-GROUP`, so a spaced title also ends at the
 * first tag between dots.
 */
function releaseEpisodeTitle(after: string): string {
  const tail = after.replace(/^[\s._-]+/, '')
  const { dotted, tokens } = tokenizeRelease(tail)

  if (dotted) {
    const firstTag = tokens.findIndex((token) => isReleaseTag(token.text))
    return joinReleaseWords(tail, dotted, firstTag === -1 ? tokens : tokens.slice(0, firstTag))
  }

  const firstTag = [...tail.matchAll(/[^\s._]+/g)].find((word) => isReleaseTag(word[0]))
  return (firstTag ? tail.slice(0, firstTag.index) : tail).replace(/[\s._\-–:,([]+$/, '').trim()
}

/**
 * Parses an episode file stem. Everything before the winning marker is the
 * show prefix, which the folder overrides; everything after ` - ` is the title.
 * A name with no delimited marker is read as a release name instead, whose
 * title ends at the first release tag.
 */
export function parseEpisodeName(stem: string): EpisodeNameParts {
  let working = (stem ?? '').trim()
  let versionLabel: string | undefined

  const trailing = TRAILING_BRACKET.exec(working)
  if (trailing) {
    working = working.slice(0, trailing.index).trim()
    if (!isReleaseGroupTag(trailing[1], working)) {
      versionLabel = trailing[1].trim()
    }
  }

  const delimited = findMarkers(working, false)
  const markers = delimited.length ? delimited : findMarkers(working, true)
  const marker = markers[markers.length - 1]

  if (!marker) {
    return {
      season: null,
      episode: null,
      ...(versionLabel && { versionLabel }),
    }
  }

  const after = working.slice(marker.end)
  const prefix = working.slice(0, marker.index).replace(/[\s._-]+$/, '').trim()
  // `_ ` is how a file name writes the colon it cannot hold: `Legends of Bikini Bottom_ Sponge-Cano`
  const title = (!delimited.length || after.startsWith('.')
    ? releaseEpisodeTitle(after)
    : after.replace(/^\s*-\s*/, '').trim()).replace(/(\S)_ /g, '$1: ')

  return {
    season: marker.season,
    episode: marker.episode,
    ...(marker.endEpisode !== undefined && marker.endEpisode > marker.episode && { endEpisode: marker.endEpisode }),
    ...(title && { title }),
    ...(versionLabel && { versionLabel }),
    ...(prefix && { showPrefix: prefix }),
  }
}

/**
 * The episode title an embedded title tag gives. Tags are often just the file's
 * own name, `Mindhunter (2017) S01E01 (1080p)` or `S01E01`, so a tag holding an
 * episode marker is read like a file name, and only a title after the marker
 * counts.
 */
export function episodeTitleFromTag(value: string | null | undefined): string | undefined {
  const text = (value ?? '').trim()

  if (!text) {
    return undefined
  }

  const parsed = parseEpisodeName(text)

  return parsed.episode === null ? text : parsed.title || undefined
}

/**
 * An episode title without a repeat of the show's name in front of it:
 * `SpongeBob SquarePants - Chocolate With Nuts` in SpongeBob SquarePants.
 */
function withoutShowName(title: string | undefined, show: MovieNameParts): string | undefined {
  const segments = (title ?? '').split(' - ')

  if (segments.length > 1 && compactTitle(segments[0]) === compactTitle(show.title)) {
    return segments.slice(1).join(' - ').trim()
  }

  return title
}

/**
 * Resolves one TV file to its show, season and episode.
 *
 * The show folder is the nearest ancestor that is neither a season folder nor
 * an `Extras` folder, stopping at the library root. A release folder (a season
 * pack, or a pack of the whole show) is passed over when the folder above it
 * names the same show; otherwise it is the show folder itself. A season pack is
 * also the season folder. A file with no marker is unsorted but stays attached
 * to the show its folder names.
 */
export function resolveEpisode(absolutePath: string, libraryRoot: string): EpisodeResolution {
  const stem = path.basename(absolutePath, path.extname(absolutePath))
  const root = stripTrailingSeparator(libraryRoot)
  const parent = path.dirname(absolutePath)
  const notes: CinemaNameNote[] = []

  const segments = relativeSegments(parent, root)

  let isExtra = false
  let extraFolderType: CinemaExtraType | null = null
  let packYear: number | null = null
  let seasonFolder: string | null = null
  let seasonFromFolder: number | null = null
  let showFromPack: MovieNameParts | null = null

  while (segments.length) {
    const last = segments[segments.length - 1]

    // A `Shorts` folder at the library root is a show called Shorts
    const folderType = segments.length > 1 ? extrasFolderType(last) : null

    if (isExtrasFolder(last) || folderType) {
      if (!isExtra) {
        extraFolderType = folderType
      }
      isExtra = true
      segments.pop()
      continue
    }

    const seasonNumber = parseSeasonFolder(last)
    if (seasonNumber !== null) {
      seasonFromFolder = seasonNumber
      seasonFolder = path.join(root, ...segments)
      segments.pop()
      continue
    }

    const pack = parseReleaseFolder(last)
    if (!pack) {
      break
    }

    if (pack.season !== null && seasonFromFolder === null) {
      seasonFromFolder = pack.season
      seasonFolder = path.join(root, ...segments)
    }

    const above = segments[segments.length - 2]
    if (above !== undefined && isSameShow(pack.show, parseShowFolder(above))) {
      packYear = packYear ?? pack.show.year
      segments.pop()
      continue
    }

    showFromPack = pack.show
    break
  }

  const parsed = parseEpisodeName(stem)

  if (!segments.length) {
    return {
      role: CinemaVideoRole.UNSORTED,
      show: null,
      showFolder: null,
      seasonFolder,
      itemFolder: parent,
      season: parsed.season,
      episode: parsed.episode,
      ...(parsed.endEpisode !== undefined && { endEpisode: parsed.endEpisode }),
      ...(parsed.title && { title: parsed.title }),
      ...(parsed.versionLabel && { versionLabel: parsed.versionLabel }),
      notes: [{ kind: 'unsorted', reason: CinemaNameReason.NO_SHOW_FOLDER }],
    }
  }

  const showFolder = path.join(root, ...segments)
  const show = showFromPack ?? parseMovieName(path.basename(showFolder), { releaseNames: false })
  const prefix = parsed.showPrefix ? parseMovieName(parsed.showPrefix) : null
  const prefixNamesShow = prefix && compactTitle(prefix.title) === compactTitle(show.title)

  if (prefix && !prefixNamesShow) {
    notes.push({ kind: 'mismatch', reason: CinemaNameReason.SHOW_PREFIX_MISMATCH })
  }

  /*
    A pack's or a file's year only describes the show, it never keys it: a show folder with no
    year must stay one show while its extras and some of its seasons carry no year at all.
  */
  const yearHint = show.year === null ? packYear ?? (prefixNamesShow ? prefix.year : null) : null
  const showYearHint = yearHint === null ? {} : { showYearHint: yearHint }

  if (isExtra) {
    const { extraType, extraTitle } = parseExtraName(stem, extraFolderType)
    return {
      role: CinemaVideoRole.EXTRA,
      show,
      ...showYearHint,
      showFolder,
      seasonFolder,
      itemFolder: parent,
      season: seasonFromFolder,
      episode: null,
      extraType,
      extraTitle,
      notes,
    }
  }

  if (parsed.season === null || parsed.episode === null) {
    return {
      role: CinemaVideoRole.UNSORTED,
      show,
      ...showYearHint,
      showFolder,
      seasonFolder,
      itemFolder: parent,
      season: seasonFromFolder,
      episode: null,
      ...(parsed.versionLabel && { versionLabel: parsed.versionLabel }),
      notes: [...notes, { kind: 'unsorted', reason: CinemaNameReason.NO_EPISODE_MARKER }],
    }
  }

  if (seasonFromFolder !== null && seasonFromFolder !== parsed.season) {
    notes.push({ kind: 'mismatch', reason: CinemaNameReason.SEASON_FOLDER_MISMATCH })
  }

  const title = withoutShowName(parsed.title, show)

  return {
    role: CinemaVideoRole.FEATURE,
    show,
    ...showYearHint,
    showFolder,
    seasonFolder,
    itemFolder: parent,
    season: parsed.season,
    episode: parsed.episode,
    ...(parsed.endEpisode !== undefined && { endEpisode: parsed.endEpisode }),
    ...(title && { title }),
    ...(parsed.versionLabel && { versionLabel: parsed.versionLabel }),
    notes,
  }
}

/**
 * True for a file inside a `Movies` or `Films` folder within a show, which is
 * neither an episode nor unsorted, so the TV scan does not index it at all. A
 * folder of that name directly in the library root is a show like any other.
 */
export function isMovieInShowFolder(absolutePath: string, libraryRoot: string): boolean {
  const segments = relativeSegments(path.dirname(absolutePath), stripTrailingSeparator(libraryRoot))
  return segments.slice(1).some((segment) => MOVIES_FOLDER.test(segment.trim()))
}

/**
 * The path segments between the library root and a directory.
 */
function relativeSegments(directory: string, root: string): string[] {
  const relative = path.relative(root, directory)

  if (!relative || relative.startsWith('..')) {
    return []
  }

  return relative.split(path.sep).filter(Boolean)
}

/**
 * Library roots arrive with and without a trailing separator.
 */
function stripTrailingSeparator(value: string): string {
  if (!value) {
    return ''
  }
  return value.length > 1 && value.endsWith(path.sep) ? value.slice(0, -1) : value
}
