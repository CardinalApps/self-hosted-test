/**
 * What a video file means inside the Cinema library. Every video file is
 * indexed; the ones whose names do not fit the folder rules are `unsorted`
 * rather than hidden.
 */
export enum CinemaVideoRole {
  FEATURE = 'feature',
  EXTRA = 'extra',
  UNSORTED = 'unsorted',
}

/**
 * The documented extra kinds. Anything else is OTHER, with the whole file stem
 * kept as the extra's title.
 */
export enum CinemaExtraType {
  TRAILER = 'trailer',
  TEASER = 'teaser',
  DELETED_SCENE = 'deleted_scene',
  BEHIND_THE_SCENES = 'behind_the_scenes',
  FEATURETTE = 'featurette',
  INTERVIEW = 'interview',
  SCENE = 'scene',
  SHORT = 'short',
  BLOOPERS = 'bloopers',
  OTHER = 'other',
}

export enum CinemaArtworkOwnerType {
  MOVIE = 'movie',
  SHOW = 'show',
  SEASON = 'season',
  EPISODE = 'episode',
}

/**
 * "Artwork" is the umbrella, a kind is one image role, and a thumbnail is a
 * rendered size of one.
 */
export enum CinemaArtworkKind {
  POSTER = 'poster',
  BACKDROP = 'backdrop',
  STILL = 'still',
  BANNER = 'banner',
  LOGO = 'logo',
  CLEARART = 'clearart',
}

export enum CinemaArtworkSource {
  SIDECAR = 'sidecar',
  EMBEDDED = 'embedded',
  EXTRACTED = 'extracted',
  // Downloaded through the Catalog API
  PROVIDER = 'provider',
}

/**
 * The one place the run-log reason strings live. They are published verbatim on
 * the help site, so they are written as plain sentences and must not drift.
 */
export enum CinemaNameReason {
  NO_EPISODE_MARKER = 'no episode marker',
  EXTRAS_FOLDER_HAS_NO_MOVIE = 'extras folder has no movie',
  EPISODE_IN_MOVIES_LIBRARY = 'tv episode in the movies library',
  NO_SHOW_FOLDER = 'file at the library root',
  NO_YEAR = 'no year in the name',
  UNPARSED_NAME = 'unreadable text after the year',
  SEASON_FOLDER_MISMATCH = 'season folder and file name disagree',
  SHOW_PREFIX_MISMATCH = 'show name in the file and the folder disagree',
}
