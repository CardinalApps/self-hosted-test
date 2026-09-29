import { Video } from '../video/video.entity'
import { Movie } from '../movie/movie.entity'
import { TvShow } from '../tv/tv-show.entity'
import { TvSeason } from '../tv/tv-season.entity'
import { TvEpisode } from '../tv/tv-episode.entity'
import { CinemaArtwork } from './cinema-artwork.entity'
import { CinemaGenre } from './cinema-genre.entity'
import { CinemaExtraType, CinemaVideoRole } from './enums'
import { CinemaSubtitleFile } from './cinema-subtitles'
import type { RecentlyAddedTvKind } from '../tv/recently-added'

// A queue is hydrated in one request, and an unbounded id list would be an unbounded query
export const MAX_HYDRATED_VIDEO_IDS = 200

/**
 * The part of a File row a Cinema client is allowed to see. The server's own directory
 * layout is not the client's business, so `absolutePath` never leaves the server: the
 * client addresses a file by its videoId and is told the size, type and name only.
 */
export type CinemaVideoFile = {
  fileId: string
  relativePath: string
  extension: string
  mimeType?: string
  size: number
  mtime?: Date
}

// A video as the Cinema endpoints return it: everything but the file's place on disk
export type CinemaVideoPublic = Omit<Video, 'file'> & {
  file?: CinemaVideoFile
}

/**
 * One playable file as the Cinema client needs it: the technical facts of the video,
 * what it is in the library, and the subtitle files sitting next to it right now.
 */
export type CinemaVideoDetail = {
  cinemaVideoId?: string
  videoId: string
  role?: CinemaVideoRole
  edition?: string
  partNumber?: number
  versionLabel?: string
  extraType?: CinemaExtraType
  extraTitle?: string
  sortKey?: string
  fileName: string
  video: CinemaVideoPublic
  subtitles: CinemaSubtitleFile[]
}

/**
 * The parts of one version of a movie or episode, in playback order. A multi-part
 * feature is one version whose parts play back to back.
 */
export type CinemaVersion = {
  key: string
  edition?: string
  versionLabel?: string
  durationSeconds: number
  parts: CinemaVideoDetail[]
}

// Where the user left off, from their newest unfinished row for this movie or episode
export type CinemaResumeState = {
  videoId: string
  positionSeconds: number
  progress: number
  completed: boolean
  updatedAt: Date
}

export type MovieDetail = Movie & {
  genres: CinemaGenre[]
  artwork: CinemaArtwork[]
  versions: CinemaVersion[]
  extras: CinemaVideoDetail[]
  resume: CinemaResumeState | null
}

export type TvSeasonSummary = {
  tvSeasonId: string
  number: number
  title?: string
  episodeCount: number
  watchedCount: number
}

export type TvShowDetail = Omit<TvShow, 'seasons'> & {
  genres: CinemaGenre[]
  artwork: CinemaArtwork[]
  seasons: TvSeasonSummary[]
  extras: CinemaVideoDetail[]
}

export type TvEpisodeProgress = {
  positionSeconds: number
  progress: number
  completed: boolean
}

export type TvEpisodeListItem = Omit<TvEpisode, 'videos'> & {
  seasonNumber: number
  videos: { videoId: string, durationSeconds?: number, sortKey?: string }[]
  progress: TvEpisodeProgress | null
}

export type TvEpisodeDetail = Omit<TvEpisode, 'videos'> & {
  season: TvSeason
  show: TvShow
  artwork: CinemaArtwork[]
  versions: CinemaVersion[]
  resume: CinemaResumeState | null
}

// One card on the Recently Added TV shelf: a batch of episodes that arrived together, as the smallest thing that
// describes it. `poster` names the artwork owner to draw, having already checked that the poster exists.
export type RecentlyAddedTvItem = {
  kind: RecentlyAddedTvKind
  show: TvShow
  season: TvSeason | null
  episode: TvEpisode | null
  episodeCount: number
  addedAt: Date
  poster: { ownerType: 'season' | 'show', ownerId: string } | null
}

// What the Cinema client hydrates a queue item with
export type CinemaVideoContext = CinemaVideoDetail & {
  movie: Movie | null
  episode: TvEpisode | null
  season: TvSeason | null
  show: TvShow | null
}

export type CinemaCounts = {
  movies: number
  shows: number
  episodes: number
  unsorted: number
}

export type CinemaGenreWithCounts = CinemaGenre & {
  movieCount: number
  showCount: number
}

export type CinemaUnsortedVideo = {
  cinemaVideoId: string
  videoId: string
  fileName: string
  relativePath: string
  durationSeconds?: number
  createdAt: Date
}
