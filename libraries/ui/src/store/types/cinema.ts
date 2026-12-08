/**
 * @file The shapes the Cinema endpoints return. Mirrors servers/media/src/modules/cinema/types.ts,
 * minus everything the server deliberately withholds: a file's place on disk never reaches a client,
 * so nothing here has an absolutePath to reach for.
 */

export type CinemaVideoRole = 'feature' | 'extra' | 'unsorted'

export type CinemaArtworkOwnerType = 'movie' | 'show' | 'season' | 'episode'

export type CinemaArtworkKind = 'poster' | 'backdrop' | 'still' | 'banner' | 'logo' | 'clearart'

// Small and medium always exist; the others are rendered on first request, and a kind without one gets the nearest
export type CinemaArtworkSize = 'xsmall_nocrop' | 'small_nocrop' | 'medium_nocrop' | 'large_nocrop' | 'xlarge_nocrop'

export type CinemaVideoStreamKind = 'video' | 'audio' | 'subtitle'

export type CinemaArtwork = {
  artworkId: string,
  ownerType: CinemaArtworkOwnerType,
  ownerId: string,
  kind: CinemaArtworkKind,
  size: string,
  relativeSrc: string,
  width?: number,
  height?: number,
  format?: string,
  source?: 'sidecar' | 'embedded' | 'extracted' | 'provider',
  // For provider artwork, the provider to credit (an id from the artwork credits)
  provider?: string | null,
  catalogItemId?: string | null,
}

export type CinemaGenre = {
  cinemaGenreId: string,
  name: string,
  sortName?: string,
}

export type CinemaGenreWithCounts = CinemaGenre & {
  movieCount: number,
  showCount: number,
}

export type CinemaVideoStream = {
  streamIndex: number,
  kind: CinemaVideoStreamKind,
  codec: string,
  codecString?: string,
  language?: string,
  title?: string,
  isDefault: boolean,
  isForced: boolean,
  isHearingImpaired: boolean,
  channels?: number,
  channelLayout?: string,
  width?: number,
  height?: number,
}

export type CinemaVideoChapter = {
  chapterIndex: number,
  startMs: number,
  endMs?: number,
  title?: string,
}

// What a client is told about the file behind a video: its name, size and type, never its path
export type CinemaVideoFile = {
  fileId: string,
  relativePath: string,
  extension: string,
  mimeType?: string,
  size: number,
  mtime?: string,
}

export type CinemaVideo = {
  videoId: string,
  container: 'matroska' | 'webm' | 'mp4' | 'quicktime',
  durationSeconds?: number,
  width?: number,
  height?: number,
  rotation?: number,
  videoCodec?: string,
  videoCodecString?: string,
  audioCodec?: string,
  audioChannels?: number,
  title?: string,
  hasEmbeddedArtwork?: boolean,
  streams?: CinemaVideoStream[],
  chapters?: CinemaVideoChapter[],
  file?: CinemaVideoFile,
}

export type CinemaSubtitleFile = {
  file: string,
  language?: string,
  isForced: boolean,
  isHearingImpaired: boolean,
  format: string,
  isConvertible: boolean,
}

// One playable file, with the subtitle files sitting beside it at the moment it was asked for
export type CinemaVideoDetail = {
  cinemaVideoId?: string,
  videoId: string,
  role?: CinemaVideoRole,
  edition?: string,
  partNumber?: number,
  versionLabel?: string,
  extraType?: string,
  extraTitle?: string,
  sortKey?: string,
  fileName: string,
  video: CinemaVideo,
  subtitles: CinemaSubtitleFile[],
}

// One version of a movie or episode. A multi-part feature is one version whose parts play in order
export type CinemaVersion = {
  key: string,
  edition?: string,
  versionLabel?: string,
  durationSeconds: number,
  parts: CinemaVideoDetail[],
}

export type CinemaResumeState = {
  videoId: string,
  positionSeconds: number,
  progress: number,
  completed: boolean,
  updatedAt: string,
}

export type Movie = {
  movieId: string,
  title: string,
  sortTitle?: string,
  year?: number,
  overview?: string,
  tagline?: string,
  contentRating?: string,
  releaseDate?: string,
  runtimeSeconds?: number,
  primaryVersionLabel?: string,
  studio?: string,
  imdbId?: string,
  createdAt?: string,
}

export type MovieListItem = Movie & {
  watched: boolean,
  rating: number | null,
  artwork?: CinemaArtwork[],
}

export type MovieDetail = Movie & {
  genres: CinemaGenre[],
  artwork: CinemaArtwork[],
  versions: CinemaVersion[],
  extras: CinemaVideoDetail[],
  resume: CinemaResumeState | null,
}

export type TvShow = {
  tvShowId: string,
  title: string,
  sortTitle?: string,
  year?: number,
  overview?: string,
  contentRating?: string,
  network?: string,
  status?: string,
  seasonCount: number,
  episodeCount: number,
  totalRuntimeSeconds?: number,
  newestEpisodeAt?: string,
  createdAt?: string,
}

export type TvShowListItem = TvShow & {
  watchedEpisodeCount: number,
  rating: number | null,
  artwork?: CinemaArtwork[],
}

export type TvSeasonSummary = {
  tvSeasonId: string,
  number: number,
  title?: string,
  episodeCount: number,
  watchedCount: number,
}

export type TvShowDetail = TvShow & {
  genres: CinemaGenre[],
  artwork: CinemaArtwork[],
  seasons: TvSeasonSummary[],
  extras: CinemaVideoDetail[],
}

export type TvSeason = {
  tvSeasonId: string,
  number: number,
  title?: string,
  episodeCount: number,
  show?: TvShow,
}

export type TvEpisodeProgress = {
  positionSeconds: number,
  progress: number,
  completed: boolean,
}

export type TvEpisode = {
  tvEpisodeId: string,
  number: number,
  endNumber?: number,
  title?: string,
  sortTitle?: string,
  overview?: string,
  airDate?: string,
  runtimeSeconds?: number,
  createdAt?: string,
}

export type TvEpisodeListItem = TvEpisode & {
  seasonNumber: number,
  season?: TvSeason,
  videos: { videoId: string, durationSeconds?: number, sortKey?: string }[],
  progress: TvEpisodeProgress | null,
}

export type TvEpisodeDetail = TvEpisode & {
  season: TvSeason,
  show: TvShow,
  artwork: CinemaArtwork[],
  versions: CinemaVersion[],
  resume: CinemaResumeState | null,
}

// A queue item hydrated back into the thing it points at
export type CinemaVideoContext = CinemaVideoDetail & {
  movie: Movie | null,
  episode: TvEpisode | null,
  season: TvSeason | null,
  show: TvShow | null,
}

export type CinemaCounts = {
  movies: number,
  shows: number,
  episodes: number,
  unsorted: number,
}

export type CinemaUnsortedVideo = {
  cinemaVideoId: string,
  videoId: string,
  fileName: string,
  relativePath: string,
  durationSeconds?: number,
  createdAt: string,
}

export type CinemaHistoryEntry = {
  playbackEntryId: string,
  positionSeconds: number,
  progress: number,
  completed: boolean,
  createdAt: string,
  updatedAt: string,
  video?: CinemaVideo,
  movie?: Movie | null,
  episode?: (TvEpisode & { season?: TvSeason }) | null,
}

// One card on the Recently Added TV shelf; `poster` names the artwork owner to draw, already known to exist
export type RecentlyAddedTvItem = {
  kind: 'episode' | 'season' | 'series',
  show: TvShow,
  season: TvSeason | null,
  episode: TvEpisode | null,
  episodeCount: number,
  addedAt: string,
  poster: { ownerType: 'season' | 'show', ownerId: string } | null,
}

export type CinemaNextUpEntry = {
  show: TvShow,
  episode: TvEpisode,
  seasonNumber: number,
  videoId: string | null,
  lastCompletedAt: string,
}
