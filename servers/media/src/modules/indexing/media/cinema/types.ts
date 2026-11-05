import { CinemaExtraType, CinemaNameReason, CinemaVideoRole } from '../../../cinema/enums'

/**
 * Identifier tags found in braces in a folder or file name, e.g.
 * `Blade Runner 2049 (2017) {imdb-tt1856101}`.
 */
export type CinemaIds = {
  imdb?: string,
  tmdb?: string,
  tvdb?: string,
}

/**
 * A note the grammar produces for the run log. Nothing is ever silently wrong:
 * a name that does not fit the documented grammar still indexes and says why.
 */
export type CinemaNameNote = {
  kind: 'suspect' | 'mismatch' | 'unsorted',
  reason: CinemaNameReason,
}

/**
 * Everything `Title (Year) - Edition - Part N [Version]` can carry.
 */
export type MovieNameParts = {
  title: string,
  year: number | null,
  ids: CinemaIds,
  edition?: string,
  partNumber?: number,
  versionLabel?: string,
  /** Read as a scene-style release name rather than the documented grammar. */
  releaseName?: boolean,
  notes: CinemaNameNote[],
}

/**
 * What one movie file resolves to: which movie it belongs to, what part it
 * plays in that movie, and which folder the artwork job should look in.
 */
export type MovieResolution = {
  role: CinemaVideoRole,
  identity: MovieNameParts,
  movieFolder: string | null,
  edition?: string,
  partNumber?: number,
  versionLabel?: string,
  extraType?: CinemaExtraType,
  extraTitle?: string,
  /** The ids a match override gave the movie, which win over any it already has. */
  overrideIds?: CinemaIds,
  notes: CinemaNameNote[],
}

/**
 * Everything `[Show Name - ]S01E05[-E06][ - Title][ [Version]]` can carry.
 */
export type EpisodeNameParts = {
  season: number | null,
  episode: number | null,
  endEpisode?: number,
  /** A lettered segment's place in its episode: `S04E12A` is part 1. */
  partNumber?: number,
  /** The day an episode named by its date aired, `YYYY-MM-DD`. */
  airDate?: string,
  title?: string,
  versionLabel?: string,
  showPrefix?: string,
  /** The episode is a bare number after a prefix, which must name the show to count. */
  bareNumber?: boolean,
}

/**
 * What one TV file resolves to. The show always comes from the folder; the
 * season and episode always come from the file when it carries a marker.
 */
export type EpisodeResolution = {
  role: CinemaVideoRole,
  show: MovieNameParts | null,
  /** The year a season pack or the file name gives a show whose folder has none. Never part of its identity. */
  showYearHint?: number,
  showFolder: string | null,
  seasonFolder: string | null,
  itemFolder: string | null,
  season: number | null,
  episode: number | null,
  endEpisode?: number,
  partNumber?: number,
  airDate?: string,
  title?: string,
  versionLabel?: string,
  extraType?: CinemaExtraType,
  extraTitle?: string,
  /** The ids a match override gave the show, which win over any it already has. */
  overrideIds?: CinemaIds,
  notes: CinemaNameNote[],
}
