import * as path from 'path'

import { CinemaExtraType, CinemaNameReason, CinemaVideoRole } from '../../../cinema/enums'
import { CinemaNameNote, EpisodeNameParts, EpisodeResolution, MovieNameParts } from './types'
import { compactTitle } from './identity-key'
import { namesOneShow } from './show-names'
import { extractIds, parseMovieName } from './movie-folder-structure'
import { extrasFolderType, isExtrasFolder, parseExtraName } from './cinema-extras'
import { findReleaseYear, isPlausibleYear, isReleaseGroupTag, isReleaseTag, joinReleaseWords, releaseYear, tokenizeRelease } from './release-name'
import { VIDEO_FILE_EXTENSIONS } from './cinema-file-extensions'

const SPELLED_NUMBERS = (
  'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty'
).split(' ')

// `Season 1`, `Season 01`, `Season-1`, `Season.1`, `Season 0`, `Season One`
const SEASON_WORD_FOLDER = new RegExp(`^season[\\s._-]?(\\d{1,4}|${SPELLED_NUMBERS.join('|')})$`, 'i')

// `Season 02-TVRip-XviD-IPT`, `S06 1080p Bluray`: a season folder with release tags after it
const SEASON_WITH_TAGS_FOLDER = /^(?:season[\s._-]?(\d{1,4})|s(\d{1,4}))[\s._-]+(.+)$/i

// `Radio Active (S1)`, `Show Name [Season 2]`
const BRACKETED_SEASON_FOLDER = /^.+?[\s._-]*[([]\s*(?:s|season[\s._-]?)(\d{1,4})\s*[)\]]$/i

// `Series 1`, the British spelling, which is only a season folder below the show folder
const SERIES_WORD_FOLDER = /^series[\s._-]?(\d{1,4})$/i

// `S01`, `s1`, but never `S01E05`
const SEASON_SHORT_FOLDER = /^s[\s-]?(\d{1,4})$/i

// `S01E05`, `s1e5`, `S01E05-E06`, `S01E05 - E06`, `S01E05E06`, `S01E05-06`, but `S05E37 - 20,000 Patties` is no range
const SE_MARKER = /s(\d{1,4})[ ._-]?e(\d{1,4})(?:(?:-e?|[ ]?-[ ]?e|e)(\d{1,4}))?/gi

/*
  `1x05`, `12x05-06`. The season is capped at two digits so that a stray
  resolution in a name (`1920x1080`) is never read as season 1920.
*/
const NX_MARKER = /(?<![\dx])(\d{1,2})x(\d{1,3})(?:-x?(\d{1,3}))?/gi

/*
  A marker filling a pair of brackets is delimited by them: `(S01E24)`, `[S2E09]`, `(S01E01-E02)` and the spelled
  `(S. 1, Ep. 26)`.
*/
const BRACKETED_MARKER = /[([]\s*(?:s(\d{1,4})[ ._-]?e(\d{1,4})(?:-?e(\d{1,4}))?|s\.?\s?(\d{1,4}),?\s*ep?\.?\s?(\d{1,4}))\s*[)\]]/gi

// The next marker of a run, `_S02E010`, `E19`, `-E03`, `S04E01`
const MARKER_LINK = /^(?:_|-|\s?-\s?(?=e))?(?:s(\d{1,4})[ ._-]?)?e(\d{1,4})(?!\d)/i

// A lettered segment of an episode, `S04E01a` or `S10E23B`, which is a part of it
const SEGMENT_LETTER = /^([a-z])(?![\p{L}\p{N}])/iu

// An episode marker with no season, `Show.Name.E01.Title`
const EPISODE_ONLY_MARKER = /(?<![\p{L}\p{N}])(?:e(\d{2,3})|ep\.?\s?(\d{1,3}))(?![\p{L}\p{N}])/giu

// An air date, `2014-01-06`, `2014.01.06`, `2012.04.4`, or the American `05-29-1992`
const YMD_DATE = /(?<![\p{L}\p{N}])(\d{4})([-._ ])(\d{2})\2(\d{1,2})(?![\p{L}\p{N}])/gu
const MDY_DATE = /(?<![\p{L}\p{N}])(\d{2})([-._])(\d{2})\2(\d{4})(?![\p{L}\p{N}])/gu

// `jayleno20110719guest`, an air date with no separators, read only when no other date is there
const COMPACT_DATE = /(?<!\d)(\d{4})(\d{2})(\d{2})(?!\d)/g

// `s01extra07`, an extra numbered like an episode
const EXTRA_MARKER = /(?<![\p{L}\p{N}])s(\d{1,4})[ ._-]?extras?[ ._-]?\d{1,3}(?![\p{L}\p{N}])/iu

// A season pack of extras, `Show.Name.S05.Extras.1080p.BluRay`, but not `Show S01 + Extras`, which holds both
const EXTRAS_PACK_WORD = /(?:^|[\s._-])(?:s\d{1,4}|season[\s._-]?\d{1,4})[\s._-]+(?:extras|bonus|featurettes)(?=[\s._-]|$)/i

// `S4 Extras`, `Season 2 Extras`
const SEASON_EXTRAS_FOLDER = /^(?:s|season[\s._-]?)(\d{1,4})[\s._-]+(?:extras|bonus|featurettes)$/i

/*
  The forms only a season folder makes readable, because their numbers could be anything else without it, in the
  order they are tried. A form that names a season counts only when it is the season folder's.
*/
const CONFIRMED_FORMS: { pattern: RegExp, read: (match: RegExpMatchArray) => { season: number | null, episode: number } }[] = [
  // `mms08e01`, a marker glued to other letters, and `S10E 20`
  { pattern: /(?<!\d)s(\d{1,4})[ ._-]?e ?(\d{1,4})(?!\d)/gi, read: (match) => ({ season: Number(match[1]), episode: Number(match[2]) }) },
  // `S0408`
  { pattern: /(?<![\p{L}\p{N}])s(\d{2})(\d{2})(?![\p{L}\p{N}])/giu, read: (match) => ({ season: Number(match[1]), episode: Number(match[2]) }) },
  // `10x01`, `6-23`, `5.01`
  {
    pattern: /(?<![\p{L}\p{N}]|\d\.)(\d{1,2})(?:x(\d{1,3})|[.-](\d{2,3}))(?![\p{L}\p{N}])/giu,
    read: (match) => ({ season: Number(match[1]), episode: Number(match[2] ?? match[3]) }),
  },
  // `101`, `2601`: the season and a two digit episode, but never a year
  {
    pattern: /(?<![\p{L}\p{N}]|\d\.)(\d{1,2})(\d{2})(?![\p{L}\p{N}])/gu,
    read: (match) => ({ season: isPlausibleYear(match[0]) ? -1 : Number(match[1]), episode: Number(match[2]) }),
  },
  // `01. Title`, `18 Title`: a bare number at the start, which names no season
  { pattern: /^(\d{1,3})(?=[\s.-]|$)/g, read: (match) => ({ season: null, episode: Number(match[1]) }) },
  // `Happy Days 212 - Title`: a bare number after the show's name
  { pattern: /(?<=\S\s)(\d{1,3})(?= - )/g, read: (match) => ({ season: null, episode: Number(match[1]) }) },
]

const BRACKET_ONLY_MARKER = new RegExp(`^${BRACKETED_MARKER.source}$`, 'i')

// A trailing bracket on an episode file is a version label, unless it is the release group's tag
const TRAILING_BRACKET = /\s*\[([^\]]+)\]\s*$/

// A season pack's season word: `S01`, `s1`, or the range `S01-S05`, which is no one season
const SEASON_TOKEN = /^s(\d{1,4})(?:-s?(\d{1,4}))?$/i

/*
  With no season folder, a number opening the name (`1.Title`, `01 - Title`) or right after the show's name
  (`Show.Name.01.Title`, `Show Name - 101 - Title`) numbers the episode.
*/
const LEADING_NUMBER = /^(\d{1,2})(?:\.|\s-\s)\s*(?=\p{L})/u
const STANDALONE_NUMBER = /(?<![\p{L}\p{N}])(\d{1,3})(?![\p{L}\p{N}]|[.,]\d)/gu
const RESOLUTION_NUMBER = /^(?:480|576|720)$/

// A broadcaster's initials in front of the show's name, `BBC.Frozen.Planet`
const BROADCASTER_PREFIX = /^\p{Lu}{2,5}[\s._-]+(?=\S)/u

// A folder of films inside a show, which the TV library leaves out
const MOVIES_FOLDER = /^(?:movies?|films?)$/i

// `Complete Series`, `Complete Collection`, `Complete Seasons`, `Complete Box Set`
const COMPLETE_WORD = /^complete$/i
const PACK_WORD = /^(?:series|collection|seasons?|box(?:set)?|pack)$/i

// The years a show ran, `1991-1999`
const YEAR_RANGE = /^[([]?(\d{4})-(\d{4})[)\]]?$/

/**
 * A Library folder inside the TV share. A show folder holds the show's seasons or episodes; any other Library folder
 * groups shows, and the folders in it are shows.
 */
export type TvLibraryFolder = {
  path: string,
  isShowFolder: boolean,
}

type MarkerCandidate = {
  index: number,
  end: number,
  season: number,
  episode: number,
  endEpisode?: number,
  partNumber?: number,
}

/**
 * Reads a season folder name. `Specials` is season 0; `1` and `Series 1` are
 * not season folders, so in the library root they are a show.
 */
export function parseSeasonFolder(name: string): number | null {
  const trimmed = (name ?? '').trim()

  if (/^specials$/i.test(trimmed)) {
    return 0
  }

  const word = SEASON_WORD_FOLDER.exec(trimmed)
  if (word) {
    return seasonNumber(word[1])
  }

  const short = SEASON_SHORT_FOLDER.exec(trimmed)
  if (short) {
    return Number(short[1])
  }

  return null
}

/**
 * A season number written in digits or spelled out.
 */
function seasonNumber(value: string): number {
  const spelled = SPELLED_NUMBERS.indexOf(value.toLowerCase())
  return spelled === -1 ? Number(value) : spelled
}

/**
 * Reads a season folder below the show folder, where `Series 1` is a season too, and so is a season folder with
 * release tags after it (`Season 02-TVRip-XviD`) or a title with the season in brackets (`Radio Active (S1)`).
 */
function parseInnerSeasonFolder(name: string): number | null {
  const trimmed = (name ?? '').trim()
  const series = SERIES_WORD_FOLDER.exec(trimmed)
  const tagged = SEASON_WITH_TAGS_FOLDER.exec(trimmed)
  const bracketed = BRACKETED_SEASON_FOLDER.exec(trimmed)

  if (parseSeasonFolder(trimmed) !== null) {
    return parseSeasonFolder(trimmed)
  }
  if (series) {
    return Number(series[1])
  }
  if (tagged && isReleaseTag(tagged[3].split(/[\s._-]+/)[0])) {
    return Number(tagged[1] ?? tagged[2])
  }
  return bracketed ? Number(bracketed[1]) : null
}

/**
 * True for a season pack of extras, `Show.Name.S05.Extras.1080p.BluRay`.
 */
function isExtrasPack(name: string): boolean {
  return extrasPackSeason(name) !== null
}

/**
 * The season a season's extras folder names, `Show.Name.S05.Extras.1080p.BluRay` or `S4 Extras`.
 */
function extrasPackSeason(name: string): number | null {
  const short = SEASON_EXTRAS_FOLDER.exec(name.trim())
  if (short) {
    return Number(short[1])
  }
  const season = parseReleaseFolder(name)?.season ?? null
  return season !== null && EXTRAS_PACK_WORD.test(name) ? season : null
}

/**
 * The season a release name's words name at `index`: `S01`, `S.1`, `Season 1`, or null for a range like
 * `S01-S05`, `S01-05` or `Seasons 1-3`. Undefined when there is no season word there.
 */
function seasonWordAt(words: string[], index: number): number | null | undefined {
  const word = words[index]
  const next = words[index + 1] ?? ''

  const short = SEASON_TOKEN.exec(word)
  if (short) {
    return short[2] === undefined ? Number(short[1]) : null
  }

  if (/^s$/i.test(word) && /^\d{1,4}$/.test(next)) {
    return Number(next)
  }

  const spelled = /^seasons?$/i.test(word) ? /^(\d{1,4})(-\d{1,4})?$/.exec(next) : null
  if (spelled) {
    return spelled[2] === undefined ? Number(spelled[1]) : null
  }

  if (/^season$/i.test(word) && SPELLED_NUMBERS.includes(next.toLowerCase())) {
    return seasonNumber(next)
  }

  return undefined
}

/**
 * The range of years a show ran, when it is a plausible one.
 */
function yearRange(word: string): number | null {
  const range = YEAR_RANGE.exec(word)
  return range && isPlausibleYear(range[1]) && isPlausibleYear(range[2]) && range[2] >= range[1] ? Number(range[1]) : null
}

/**
 * True when the word at `index` can follow `Complete` in a pack's name: the end of the name, a pack word,
 * a season word, the years or a release tag. `The Complete Guide` is a title.
 */
function endsPackName(words: string[], index: number): boolean {
  const word = words[index]
  return word === undefined
    || PACK_WORD.test(word)
    || seasonWordAt(words, index) !== undefined
    || yearRange(word) !== null
    || isReleaseTag(word)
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

    if (seasonWordAt(words, index) !== undefined || yearRange(word) !== null) {
      end = index
    } else if (COMPLETE_WORD.test(word) && endsPackName(words, index + 1)) {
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
  const year = yearIndex === -1 ? yearRange(words[end] ?? '') : releaseYear(tokens[yearIndex])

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
    const season = seasonWordAt(words, index)
    if (season !== undefined) {
      return season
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
    || stem.slice(end).startsWith('[')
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
      const candidate = extendMarker(stem, {
        index: match.index ?? 0,
        end: (match.index ?? 0) + match[0].length,
        season: Number(match[1]),
        episode: Number(match[2]),
        ...(match[3] !== undefined && { endEpisode: Number(match[3]) }),
      })
      if (accepts(stem, candidate.index, candidate.end)) {
        candidates.push(candidate)
      }
    }
  }

  if (!loose) {
    for (const match of stem.matchAll(BRACKETED_MARKER)) {
      const end = match[3] ?? match[2]
      candidates.push({
        index: match.index ?? 0,
        end: (match.index ?? 0) + match[0].length,
        season: Number(match[1] ?? match[4]),
        episode: Number(match[2] ?? match[5]),
        ...(match[3] !== undefined && { endEpisode: Number(end) }),
      })
    }
  }

  // The links of a run are markers of their own too, so only the run's first one stays
  return candidates
    .sort((a, b) => a.index - b.index)
    .filter((candidate, index, sorted) => !sorted.slice(0, index).some((other) => candidate.index < other.end))
}

/**
 * Takes in what is glued to a marker: the rest of a run of episodes (`S02E009_S02E010_S02E011`, `S03E18E19E20`),
 * where a marker of another season is passed over, and a lettered segment (`S04E01a`).
 */
function extendMarker(stem: string, marker: MarkerCandidate): MarkerCandidate {
  const extended = { ...marker }

  for (let link = MARKER_LINK.exec(stem.slice(extended.end)); link; link = MARKER_LINK.exec(stem.slice(extended.end))) {
    extended.end += link[0].length
    if (link[1] === undefined || Number(link[1]) === extended.season) {
      extended.endEpisode = Number(link[2])
    }
  }

  const letter = SEGMENT_LETTER.exec(stem.slice(extended.end))
  if (letter) {
    extended.end += 1
    extended.partNumber = letter[1].toLowerCase().charCodeAt(0) - 96
  }

  return extended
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
 * title ends at the first release tag. A name with no marker at all can still
 * be named by its air date, carry an episode with no season (`E01`), or, given
 * the season its folder names, number the episode in a way only that season
 * confirms (`10x01`, `101`, `01. Title`).
 */
export function parseEpisodeName(stem: string, folderSeason: number | null = null): EpisodeNameParts {
  let working = (stem ?? '').trim()
  let versionLabel: string | undefined

  const trailing = TRAILING_BRACKET.exec(working)
  if (trailing && !BRACKET_ONLY_MARKER.test(trailing[0].trim())) {
    working = working.slice(0, trailing.index).trim()
    if (!isReleaseGroupTag(trailing[1], working)) {
      versionLabel = trailing[1].trim()
    }
  }

  const label = versionLabel ? { versionLabel } : {}
  const delimited = findMarkers(working, false)
  const markers = delimited.length ? delimited : findMarkers(working, true)
  const marker = markers[markers.length - 1]

  if (!marker) {
    return {
      ...(parseUnmarkedName(working, folderSeason) ?? { season: null, episode: null }),
      ...label,
    }
  }

  // A tag glued to the marker, `S01E04[S].Title`, is neither title nor version
  const after = working.slice(marker.end).replace(/^\[[^\]]*\]/, '')
  const prefix = working.slice(0, marker.index).replace(/[\s._-]+$/, '').trim()
  // `_ ` is how a file name writes the colon it cannot hold: `Legends of Bikini Bottom_ Sponge-Cano`
  const title = (!delimited.length || after.startsWith('.')
    ? releaseEpisodeTitle(after)
    : after.replace(/^\s*-\s*/, '').trim()).replace(/(\S)_ /g, '$1: ')

  return {
    season: marker.season,
    episode: marker.episode,
    ...(marker.endEpisode !== undefined && marker.endEpisode > marker.episode && { endEpisode: marker.endEpisode }),
    ...(marker.partNumber !== undefined && { partNumber: marker.partNumber }),
    ...(title && { title }),
    ...label,
    ...(prefix && { showPrefix: prefix }),
  }
}

/**
 * Reads a name with no episode marker: an air date, then an episode with no
 * season, then the numbers the season folder confirms. Null when none of them
 * is there.
 */
function parseUnmarkedName(working: string, folderSeason: number | null): EpisodeNameParts | null {
  const dated = findAirDate(working)
  if (dated) {
    const { year, month, day } = dated
    const airDate = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
    return {
      ...namedAround(working, dated.index, dated.end),
      season: folderSeason ?? year,
      episode: year * 10000 + month * 100 + day,
      airDate,
      title: unwrapped(releaseEpisodeTitle(working.slice(dated.end))) || airDate,
    }
  }

  const episodeOnly = [...working.matchAll(EPISODE_ONLY_MARKER)][0]
  if (episodeOnly) {
    const index = episodeOnly.index ?? 0
    return {
      ...namedAround(working, index, index + episodeOnly[0].length),
      season: folderSeason ?? 1,
      episode: Number(episodeOnly[1] ?? episodeOnly[2]),
    }
  }

  if (folderSeason === null) {
    return null
  }

  for (const { pattern, read } of CONFIRMED_FORMS) {
    for (const match of working.matchAll(pattern)) {
      const { season, episode } = read(match)
      if (season === null || season === folderSeason) {
        const index = match.index ?? 0
        return {
          ...namedAround(working, index, index + match[0].length),
          season: folderSeason,
          episode,
          ...(season === null && index > 0 && { bareNumber: true }),
        }
      }
    }
  }

  return null
}

/**
 * The show prefix and title around the part of a name that numbers the episode.
 */
function namedAround(working: string, index: number, end: number): Pick<EpisodeNameParts, 'title' | 'showPrefix'> {
  const prefix = working.slice(0, index).replace(/[\s._-]+$/, '').trim()
  // A release year after the number, `Band.Of.Brothers.E01.2001.1080p`, is no title
  const title = releaseEpisodeTitle(working.slice(end)).replace(/^\d{4}$/, (year) => isPlausibleYear(year) ? '' : year)
  return {
    ...(title && { title }),
    ...(prefix && { showPrefix: prefix }),
  }
}

/**
 * Reads the number of an episode with no marker and no season folder, the way a miniseries numbers its parts: as
 * the episode of season 1, or as the season and a two digit episode when it has three digits (`101`, as a season
 * folder would confirm it). The number must open the name, in a name with no year that could make it a film, or
 * come right after the show's name. Null for anything else.
 */
function parseSeasonlessNumber(stem: string, show: MovieNameParts): EpisodeNameParts | null {
  const working = stem.replace(TRAILING_BRACKET, '').trim()

  const leading = LEADING_NUMBER.exec(working)
  const hasYear = [...working.matchAll(/(?<!\d)\d{4}(?!\d)/g)].some((year) => isPlausibleYear(year[0]))
  if (leading && !hasYear && Number(leading[1]) > 0) {
    return { ...namedAround(working, 0, leading[0].length), season: 1, episode: Number(leading[1]) }
  }

  for (const match of working.matchAll(STANDALONE_NUMBER)) {
    const index = match.index ?? 0
    const end = index + match[0].length
    const prefix = working.slice(0, index)
    const digits = match[1]
    const season = digits.length === 3 ? Number(digits[0]) : 1
    const episode = Number(digits.length === 3 ? digits.slice(1) : digits)

    if (!/[\s._-]$/.test(prefix) || !/^(?:$|[\s._\-([])/.test(working.slice(end))) {
      continue
    }
    if (!namesShow(prefix.replace(/[\s._-]+$/, ''), show) || episode === 0 || RESOLUTION_NUMBER.test(digits)) {
      continue
    }

    const { title, ...rest } = namedAround(working, index, end)
    const withoutYear = title?.replace(/\s(\d{4})$/, (text, year) => isPlausibleYear(year) ? '' : text)
    return { ...rest, ...(withoutYear && { title: withoutYear }), season, episode }
  }

  return null
}

/**
 * True when the words in front of a number are the show's name, perhaps after a broadcaster's initials.
 */
function namesShow(prefix: string, show: MovieNameParts): boolean {
  const names = (value: string) => Boolean(value) && compactTitle(value) === compactTitle(show.title)
  return names(prefix) || names(prefix.replace(BROADCASTER_PREFIX, ''))
}

/**
 * The first real calendar date in a name.
 */
function findAirDate(working: string): { index: number, end: number, year: number, month: number, day: number } | null {
  const dates = [
    ...[...working.matchAll(YMD_DATE)].map((match) => ({ match, year: match[1], month: match[3], day: match[4] })),
    ...[...working.matchAll(MDY_DATE)].map((match) => ({ match, year: match[4], month: match[1], day: match[3] })),
  ].sort((a, b) => (a.match.index ?? 0) - (b.match.index ?? 0))

  const compact = [...working.matchAll(COMPACT_DATE)].map((match) => ({ match, year: match[1], month: match[2], day: match[3] }))

  for (const { match, year, month, day } of [...dates, ...compact]) {
    const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)))
    if (isPlausibleYear(year) && date.getUTCMonth() === Number(month) - 1 && date.getUTCDate() === Number(day)) {
      const index = match.index ?? 0
      return { index, end: index + match[0].length, year: Number(year), month: Number(month), day: Number(day) }
    }
  }

  return null
}

/**
 * A title wholly in parentheses, `(Mel Gibson, Molly Ivins)`, without them.
 */
function unwrapped(title: string): string {
  const inner = /^\(([^()]*)\)$/.exec(title)
  return inner ? inner[1].trim() : title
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
 * True when a folder's own entries make it a show folder rather than a folder of shows: it holds a season folder, a
 * season pack of the same show, or an episode file.
 */
export function isShowFolderListing(folderName: string, entries: { name: string, isDirectory: boolean }[]): boolean {
  const show = parseShowFolder(folderName)

  return entries.some(({ name, isDirectory }) => {
    if (!isDirectory) {
      const extension = path.extname(name).slice(1).toLowerCase()
      return VIDEO_FILE_EXTENSIONS.has(extension) && parseEpisodeName(path.basename(name, path.extname(name))).episode !== null
    }

    const pack = parseReleaseFolder(name)
    return parseInnerSeasonFolder(name) !== null || (pack !== null && pack.season !== null && isSameShow(pack.show, show))
  })
}

/**
 * The folder whose folders are shows: the deepest Library folder holding the directory, or the parent of one that is
 * a show folder. Without one it is the library root. A Library on a season or extras folder is inside a show, so it
 * is passed over.
 */
function showsRoot(directory: string, root: string, libraryFolders: TvLibraryFolder[]): string {
  let showsRootFolder = root
  let deepest = 0

  for (const libraryFolder of libraryFolders) {
    const folder = stripTrailingSeparator(libraryFolder.path)
    const depth = relativeSegments(folder, root).length
    const name = path.basename(folder)
    const holdsDirectory = directory === folder || directory.startsWith(folder + path.sep)
    const insideShow = parseInnerSeasonFolder(name) !== null
      || (parseReleaseFolder(name)?.season ?? null) !== null
      || isExtrasFolder(name)
      || extrasFolderType(name) !== null

    if (depth > deepest && holdsDirectory && !insideShow) {
      showsRootFolder = libraryFolder.isShowFolder ? path.dirname(folder) : folder
      deepest = depth
    }
  }

  return showsRootFolder
}

/**
 * Resolves one TV file to its show, season and episode.
 *
 * The show folder is the folder directly below the shows root (the library
 * root, or the deepest Library folder holding the file), and its name, cleaned
 * of release tags, is the show. Nothing below it is ever another show: those
 * folders are seasons, season packs, releases, discs or extras. The deepest
 * season folder or season pack is the season folder, and an `Extras` folder
 * anywhere below the show makes the file an extra. A file with no marker is
 * unsorted but stays attached to its show.
 */
export function resolveEpisode(absolutePath: string, libraryRoot: string, libraryFolders: TvLibraryFolder[] = []): EpisodeResolution {
  const stem = path.basename(absolutePath, path.extname(absolutePath))
  const parent = path.dirname(absolutePath)
  const root = showsRoot(parent, stripTrailingSeparator(libraryRoot), libraryFolders)
  const notes: CinemaNameNote[] = []

  const segments = relativeSegments(parent, root)

  // `/tv/Season 01/…` has a season but no show
  const showDepth = segments.length && parseSeasonFolder(segments[0]) === null ? 1 : 0
  const show = showDepth ? parseShowFolder(segments[0]) : null
  const showFolder = showDepth ? path.join(root, segments[0]) : null

  let isExtra = false
  let extraFolderType: CinemaExtraType | null = null
  let packYear: number | null = null
  let seasonFolder: string | null = null
  let seasonFromFolder: number | null = null

  for (let index = segments.length - 1; index >= showDepth; index--) {
    const name = segments[index]
    const folderType = extrasFolderType(name)
    const pack = parseReleaseFolder(name)

    if (isExtrasFolder(name) || folderType || isExtrasPack(name)) {
      if (!isExtra) {
        extraFolderType = folderType
      }
      isExtra = true
      if (!isExtrasPack(name)) {
        continue
      }
    }

    const season = parseInnerSeasonFolder(name) ?? pack?.season ?? extrasPackSeason(name)

    if (season !== null && seasonFromFolder === null) {
      seasonFromFolder = season
      seasonFolder = path.join(root, ...segments.slice(0, index + 1))
    }

    if (show && pack?.show.year && packYear === null && isSameShow(pack.show, show)) {
      packYear = pack.show.year
    }
  }

  // A season pack in the shows root is the show folder and the season folder at once
  const rootSeason = showDepth && seasonFromFolder === null ? parseReleaseFolder(segments[0])?.season ?? null : null
  if (rootSeason !== null) {
    seasonFromFolder = rootSeason
    seasonFolder = showFolder
  }

  const extraMarker = EXTRA_MARKER.exec(stem)
  const named = parseEpisodeName(stem, seasonFromFolder)
  const seasonless = named.episode === null && seasonFromFolder === null && show && !isExtra && !extraMarker
    ? parseSeasonlessNumber(stem, show)
    : null
  const parsed = seasonless ? { ...seasonless, ...(named.versionLabel && { versionLabel: named.versionLabel }) } : named

  if (!show) {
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

  const prefix = parsed.showPrefix ? parseMovieName(parsed.showPrefix) : null
  const prefixNamesShow = prefix && compactTitle(prefix.title) === compactTitle(show.title)
  const prefixNamesOtherShow = prefix && !prefixNamesShow && namesOtherShow(prefix.title, show, segments.slice(showDepth))

  /*
    A pack's or a file's year only describes the show, it never keys it: a show folder with no
    year must stay one show while its extras and some of its seasons carry no year at all.
  */
  const yearHint = show.year === null ? packYear ?? (prefixNamesShow ? prefix.year : null) : null
  const showYearHint = yearHint === null ? {} : { showYearHint: yearHint }

  if (isExtra || (extraMarker && parsed.episode === null)) {
    const { extraType, extraTitle } = isExtra
      ? parseExtraName(stem, extraFolderType)
      : { extraType: CinemaExtraType.OTHER, extraTitle: releaseEpisodeTitle(stem.slice(extraMarker.index + extraMarker[0].length)) || stem }
    return {
      role: CinemaVideoRole.EXTRA,
      show,
      ...showYearHint,
      showFolder,
      seasonFolder,
      itemFolder: parent,
      season: isExtra ? seasonFromFolder : Number(extraMarker[1]),
      episode: null,
      extraType,
      extraTitle,
      notes,
    }
  }

  // `Top 10 - Best Moments` numbers nothing; `Happy Days 212 - Letting Go` does
  const unconfirmedNumber = parsed.bareNumber && !prefixNamesShow

  if (parsed.season === null || parsed.episode === null || unconfirmedNumber) {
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

  if (prefixNamesOtherShow) {
    notes.push({ kind: 'mismatch', reason: CinemaNameReason.SHOW_PREFIX_MISMATCH })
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
    ...(parsed.partNumber !== undefined && { partNumber: parsed.partNumber }),
    ...(parsed.airDate && { airDate: parsed.airDate }),
    ...(title && { title }),
    ...(parsed.versionLabel && { versionLabel: parsed.versionLabel }),
    notes,
  }
}

/**
 * True when an episode's show prefix names a different show than its folder (`Douglas.Is.Cancelled.S01E01` in `Doom
 * Patrol`). A prefix naming a plain folder below the show, such as one course of `MasterClass`, names that folder.
 */
function namesOtherShow(prefix: string, show: MovieNameParts, foldersBelowShow: string[]): boolean {
  if (namesOneShow(prefix, show.title)) {
    return false
  }

  return !foldersBelowShow.some((name) => /\p{L}/u.test(name)
    && parseReleaseFolder(name) === null
    && parseInnerSeasonFolder(name) === null
    && parseEpisodeName(name).episode === null
    && namesOneShow(prefix, parseMovieName(name, { releaseNames: false }).title))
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
