import * as path from 'path'

import { CinemaNameReason, CinemaVideoRole } from '../../../cinema/enums'
import { CinemaNameNote, EpisodeNameParts, EpisodeResolution } from './types'
import { normalize } from './identity-key'
import { parseMovieName } from './movie-folder-structure'
import { isExtrasFolder, parseExtraName } from './cinema-extras'

// `Season 1`, `Season 01`, `Season-1`, `Season 0`
const SEASON_WORD_FOLDER = /^season[\s-]?(\d{1,4})$/i

// `S01`, `s1`, but never `S01E05`
const SEASON_SHORT_FOLDER = /^s[\s-]?(\d{1,4})$/i

// `S01E05`, `s1e5`, `S01E05-E06`, `S01E05E06`, `S01E05-06`
const SE_MARKER = /s(\d{1,4})[ ._-]?e(\d{1,4})(?:(?:[ ]?-[ ]?e?|e)(\d{1,4}))?/gi

/*
  `1x05`, `12x05-06`. The season is capped at two digits so that a stray
  resolution in a name (`1920x1080`) is never read as season 1920.
*/
const NX_MARKER = /(?<![\dx])(\d{1,2})x(\d{1,3})(?:-x?(\d{1,3}))?/gi

// A trailing bracket on an episode file is always a version label
const TRAILING_BRACKET = /\s*\[([^\]]+)\]\s*$/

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
 * A marker only counts when it is delimited: preceded by the start of the name
 * or ` - `, and followed by the end, ` - `, ` [` or `.`.
 */
function isDelimited(stem: string, index: number, end: number): boolean {
  const before = index === 0 || stem.slice(0, index).endsWith(' - ')
  const after = end === stem.length
    || stem.slice(end).startsWith(' - ')
    || stem.slice(end).startsWith(' [')
    || stem.slice(end).startsWith('.')

  return before && after
}

/**
 * Collects every delimited episode marker in a stem, in the order they appear.
 */
function findMarkers(stem: string): MarkerCandidate[] {
  const candidates: MarkerCandidate[] = []

  for (const match of stem.matchAll(SE_MARKER)) {
    const index = match.index ?? 0
    const end = index + match[0].length
    if (isDelimited(stem, index, end)) {
      candidates.push({
        index,
        end,
        season: Number(match[1]),
        episode: Number(match[2]),
        ...(match[3] !== undefined && { endEpisode: Number(match[3]) }),
      })
    }
  }

  for (const match of stem.matchAll(NX_MARKER)) {
    const index = match.index ?? 0
    const end = index + match[0].length
    if (isDelimited(stem, index, end)) {
      candidates.push({
        index,
        end,
        season: Number(match[1]),
        episode: Number(match[2]),
        ...(match[3] !== undefined && { endEpisode: Number(match[3]) }),
      })
    }
  }

  return candidates.sort((a, b) => a.index - b.index)
}

/**
 * Parses an episode file stem. Everything before the winning marker is the
 * show prefix, which the folder overrides; everything after ` - ` is the title.
 */
export function parseEpisodeName(stem: string): EpisodeNameParts {
  let working = (stem ?? '').trim()
  let versionLabel: string | undefined

  const trailing = TRAILING_BRACKET.exec(working)
  if (trailing) {
    versionLabel = trailing[1].trim()
    working = working.slice(0, trailing.index).trim()
  }

  const markers = findMarkers(working)
  const marker = markers[markers.length - 1]

  if (!marker) {
    return {
      season: null,
      episode: null,
      ...(versionLabel && { versionLabel }),
    }
  }

  const prefix = working.slice(0, marker.index).replace(/\s*-\s*$/, '').trim()
  const title = working.slice(marker.end).replace(/^\s*-\s*/, '').trim()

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
 * Resolves one TV file to its show, season and episode.
 *
 * The show folder is the nearest ancestor that is neither a season folder nor
 * an `Extras` folder, stopping at the library root. A file with no marker is
 * unsorted but stays attached to the show its folder names.
 */
export function resolveEpisode(absolutePath: string, libraryRoot: string): EpisodeResolution {
  const stem = path.basename(absolutePath, path.extname(absolutePath))
  const root = stripTrailingSeparator(libraryRoot)
  const parent = path.dirname(absolutePath)
  const notes: CinemaNameNote[] = []

  const segments = relativeSegments(parent, root)

  let isExtra = false
  let seasonFolder: string | null = null
  let seasonFromFolder: number | null = null

  while (segments.length) {
    const last = segments[segments.length - 1]

    if (isExtrasFolder(last)) {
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
  const show = parseMovieName(path.basename(showFolder), { releaseNames: false })

  if (parsed.showPrefix && normalize(parsed.showPrefix) !== normalize(show.title)) {
    notes.push({ kind: 'mismatch', reason: CinemaNameReason.SHOW_PREFIX_MISMATCH })
  }

  if (isExtra) {
    const { extraType, extraTitle } = parseExtraName(stem)
    return {
      role: CinemaVideoRole.EXTRA,
      show,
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

  return {
    role: CinemaVideoRole.FEATURE,
    show,
    showFolder,
    seasonFolder,
    itemFolder: parent,
    season: parsed.season,
    episode: parsed.episode,
    ...(parsed.endEpisode !== undefined && { endEpisode: parsed.endEpisode }),
    ...(parsed.title && { title: parsed.title }),
    ...(parsed.versionLabel && { versionLabel: parsed.versionLabel }),
    notes,
  }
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
