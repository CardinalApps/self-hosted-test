import * as path from 'path'

import { CinemaNameReason, CinemaVideoRole } from '../../../cinema/enums'
import { MatchOverrideTarget } from '../../../cinema-match/enums'
import { CinemaIds, CinemaNameNote, EpisodeResolution, MovieNameParts, MovieResolution } from './types'

/**
 * The fields of a match override the resolvers read. The entity has this shape.
 */
export type MatchOverrideIdentity = {
  target: MatchOverrideTarget | `${MatchOverrideTarget}`,
  path: string,
  title?: string | null,
  year?: number | null,
  edition?: string | null,
  showTitle?: string | null,
  showYear?: number | null,
  season?: number | null,
  episode?: number | null,
  endEpisode?: number | null,
  imdbId?: string | null,
  tmdbId?: string | null,
  tvdbId?: string | null,
}

// Notes about the show's name, which a show override answers
const SHOW_NAME_REASONS = new Set<string>([CinemaNameReason.SHOW_PREFIX_MISMATCH, CinemaNameReason.NO_SHOW_FOLDER])

/**
 * The overrides that apply to a file, most specific first: the file's own, then each folder above it from the deepest
 * up. Paths are relative to the media directory, like File.relativePath.
 */
export function applicableOverrides<T extends MatchOverrideIdentity>(relativePath: string, overrides: T[]): T[] {
  const found: T[] = []
  const own = overrides.find((override) => override.target === MatchOverrideTarget.FILE && override.path === relativePath)

  if (own) {
    found.push(own)
  }

  let folder = path.dirname(relativePath)

  while (folder && folder !== path.sep && folder !== '.') {
    const override = overrides.find((candidate) => candidate.target === MatchOverrideTarget.FOLDER && candidate.path === folder)
    if (override) {
      found.push(override)
    }
    folder = path.dirname(folder)
  }

  return found
}

/**
 * Applies a file's movie override. The override is the whole identity: an absent year or edition means none. A file
 * the names left unsorted becomes a feature; an extra stays an extra, of the movie the override names.
 */
export function applyMovieOverrides(resolution: MovieResolution, overrides: MatchOverrideIdentity[]): MovieResolution {
  const override = overrides.find((candidate) => candidate.target === MatchOverrideTarget.FILE && candidate.title)

  if (!override) {
    return resolution
  }

  const overrideIds = idsOf(override)
  const role = resolution.role === CinemaVideoRole.EXTRA ? CinemaVideoRole.EXTRA : CinemaVideoRole.FEATURE
  const identity: MovieNameParts = {
    ...resolution.identity,
    title: override.title,
    year: override.year ?? null,
    ids: { ...resolution.identity.ids, ...overrideIds },
    notes: [],
  }
  delete identity.edition

  const next: MovieResolution = { ...resolution, role, identity, overrideIds, notes: [] }
  delete next.edition

  if (role === CinemaVideoRole.FEATURE && override.edition) {
    next.edition = override.edition
  }

  return next
}

/**
 * Applies the overrides of a TV file. The show comes from the most specific override that names one; the season and
 * episode only from the file's own override, which makes the file an episode whatever it was.
 */
export function applyEpisodeOverrides(resolution: EpisodeResolution, overrides: MatchOverrideIdentity[]): EpisodeResolution {
  const showOverride = overrides.find((candidate) => candidate.showTitle)
  const numbers = overrides.find((candidate) => {
    return candidate.target === MatchOverrideTarget.FILE && isNumber(candidate.season) && isNumber(candidate.episode)
  })

  if (!showOverride && !numbers) {
    return resolution
  }

  const next: EpisodeResolution = { ...resolution }
  let notes: CinemaNameNote[] = resolution.notes

  if (showOverride) {
    next.overrideIds = idsOf(showOverride)
    next.show = {
      title: showOverride.showTitle,
      year: showOverride.showYear ?? null,
      ids: { ...resolution.show?.ids, ...next.overrideIds },
      notes: [],
    }
    delete next.showYearHint
    notes = notes.filter((note) => !SHOW_NAME_REASONS.has(note.reason))
  }

  if (numbers) {
    next.role = CinemaVideoRole.FEATURE
    next.season = numbers.season
    next.episode = numbers.episode
    delete next.endEpisode
    delete next.extraType
    delete next.extraTitle
    if (isNumber(numbers.endEpisode) && numbers.endEpisode > numbers.episode) {
      next.endEpisode = numbers.endEpisode
    }
    notes = []
  } else if (resolution.role === CinemaVideoRole.UNSORTED && !resolution.show) {
    // A file at the library root resolved with no show; its name may still have numbered it
    if (isNumber(resolution.season) && isNumber(resolution.episode)) {
      next.role = CinemaVideoRole.FEATURE
      notes = []
    } else {
      notes = [{ kind: 'unsorted', reason: CinemaNameReason.NO_EPISODE_MARKER }]
    }
  }

  if (!next.show && next.role === CinemaVideoRole.FEATURE) {
    // Numbers with no show anywhere cannot make an episode
    return { ...resolution }
  }

  next.notes = notes

  return next
}

/**
 * What the overrides of a file say, flattened, so the indexer can store it beside the folder structure and tell that
 * an override was added, changed or removed.
 */
export function matchOverrideStructure(overrides: MatchOverrideIdentity[]): Record<string, string | number> {
  if (!overrides.length) {
    return {}
  }

  const own = overrides.find((override) => override.target === MatchOverrideTarget.FILE)
  const showOverride = overrides.find((override) => override.showTitle)
  const idSource = own?.title ? own : showOverride

  const values: Record<string, string | number | null | undefined> = {
    paths: overrides.map((override) => override.path).join('|'),
    title: own?.title,
    year: own?.year,
    edition: own?.edition,
    showTitle: showOverride?.showTitle,
    showYear: showOverride?.showYear,
    season: own?.season,
    episode: own?.episode,
    endEpisode: own?.endEpisode,
    imdbId: idSource?.imdbId,
    tmdbId: idSource?.tmdbId,
    tvdbId: idSource?.tvdbId,
  }

  return Object.fromEntries(Object.entries(values).filter(([, value]) => value !== undefined && value !== null && value !== ''))
}

function idsOf(override: MatchOverrideIdentity): CinemaIds {
  const ids: CinemaIds = {}
  if (override.imdbId) ids.imdb = override.imdbId
  if (override.tmdbId) ids.tmdb = override.tmdbId
  if (override.tvdbId) ids.tvdb = override.tvdbId
  return ids
}

function isNumber(value: number | null | undefined): value is number {
  return typeof value === 'number' && Number.isInteger(value)
}
