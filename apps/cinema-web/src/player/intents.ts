import { movieArtworkUrl, tvArtworkUrl } from '@cardinalapps/ui/src/lib/mediaServer/resourceUrl'
import type {
  CinemaHistoryEntry,
  CinemaResumeState,
  CinemaUnsortedVideo,
  CinemaVideoDetail,
  MovieDetail,
  TvEpisodeDetail,
  TvEpisodeListItem,
} from '@cardinalapps/ui/src/store/types/cinema'

import type { PlayKind } from './runMeta'

/*
  How a page asks for playback, as the TV's intents do: an ordered run of videos and where to start.
  Pages never build players. An item without `part` is hydrated (`/cinema/videos`) before it plays.
*/
export type PlayItem = {
  kind: PlayKind,
  videoId: string,
  title: string,
  subtitle: string,
  resumeSeconds: number,
  part?: CinemaVideoDetail,
  poster?: string,
  movie?: { movieId: string, versionIndex: number },
}

export type PlayIntent = { items: PlayItem[], startIndex: number }

// The words an intent writes into titles: ` (part 2)` and an extra's kind.
export type IntentWords = {
  part: (title: string, n: number) => string,
  extraKind: (kind: string) => string,
  untitled: string,
}

// "S1E2", or "S1E2-E3" for a file spanning episodes.
export const episodeCode = (season?: number | null, number?: number | null, endNumber?: number | null): string => {
  const code = `S${season ?? 0}E${number ?? 0}`

  return endNumber != null && endNumber !== number ? `${code}-E${endNumber}` : code
}

const episodeLine = (season: number | null | undefined, episode: { number?: number, endNumber?: number, title?: string }) => (
  `${episodeCode(season, episode.number, episode.endNumber)} · ${episode.title ?? ''}`
)

// A resume record worth resuming: unfinished, and past the start.
export const resumes = (resume?: Pick<CinemaResumeState, 'completed' | 'positionSeconds'> | null): resume is CinemaResumeState => (
  !!resume && resume.completed !== true && (resume.positionSeconds ?? 0) > 0
)

const still = (episodeId: string) => tvArtworkUrl('episode', episodeId, 'still', 'medium_nocrop')

// Every part of the chosen version in order, from the part the server's resume points at, unless `fromStart`.
export const forMovie = (movie: MovieDetail, words: IntentWords, versionIndex = 0, fromStart = false): PlayIntent | null => {
  const parts = movie.versions?.[versionIndex]?.parts ?? []

  if (!parts.length) {
    return null
  }

  let startIndex = 0
  const items = parts.map((part, index): PlayItem => {
    const resumed = !fromStart && resumes(movie.resume) && movie.resume.videoId === part.videoId

    if (resumed) {
      startIndex = index
    }

    return {
      kind: 'movie',
      videoId: part.videoId,
      title: parts.length > 1 ? words.part(movie.title, index + 1) : movie.title,
      subtitle: '',
      resumeSeconds: resumed ? movie.resume?.positionSeconds ?? 0 : 0,
      part,
      poster: movieArtworkUrl(movie.movieId, 'backdrop', 'large_nocrop'),
      movie: { movieId: movie.movieId, versionIndex },
    }
  })

  return { items, startIndex }
}

// One episode's parts: titled by its show, with `S1E2 · Title` under it.
export const forEpisode = (episode: TvEpisodeDetail, words: IntentWords, versionIndex = 0, fromStart = false): PlayIntent | null => {
  const parts = episode.versions?.[versionIndex]?.parts ?? []

  if (!parts.length) {
    return null
  }

  const line = episodeLine(episode.season?.number, episode)
  let startIndex = 0
  const items = parts.map((part, index): PlayItem => {
    const resumed = !fromStart && resumes(episode.resume) && episode.resume.videoId === part.videoId

    if (resumed) {
      startIndex = index
    }

    return {
      kind: 'episode',
      videoId: part.videoId,
      title: episode.show?.title ?? episode.season?.show?.title ?? '',
      subtitle: parts.length > 1 ? words.part(line, index + 1) : line,
      resumeSeconds: resumed ? episode.resume?.positionSeconds ?? 0 : 0,
      part,
      poster: still(episode.tvEpisodeId),
    }
  })

  return { items, startIndex }
}

/*
  "Play from here": the episode at `fromIndex` of a show's episodes (in season, then number order) and
  every later one, specials left out unless the run starts on one. Each resumes from its own progress.
*/
export const forEpisodeRun = (episodes: TvEpisodeListItem[], fromIndex: number, showTitle: string, only = false): PlayIntent | null => {
  if (fromIndex < 0 || fromIndex >= episodes.length) {
    return null
  }

  const startsOnSpecial = (episodes[fromIndex].seasonNumber ?? 0) === 0
  const items: PlayItem[] = []

  for (let index = fromIndex; index < episodes.length; index++) {
    const episode = episodes[index]
    const special = (episode.seasonNumber ?? 0) === 0
    const videoId = episode.videos?.[0]?.videoId

    if (videoId && (index === fromIndex || startsOnSpecial || !special)) {
      items.push({
        kind: 'episode',
        videoId,
        title: showTitle,
        subtitle: episodeLine(episode.seasonNumber, episode),
        resumeSeconds: resumes(episode.progress) ? episode.progress?.positionSeconds ?? 0 : 0,
        poster: still(episode.tvEpisodeId),
      })
    }

    if (only) {
      break
    }
  }

  return items.length ? { items, startIndex: 0 } : null
}

// A history or Continue Watching row: that one video, from where it stopped unless it was finished.
export const forHistoryEntry = (entry: CinemaHistoryEntry): PlayIntent | null => {
  const videoId = entry.video?.videoId

  if (!videoId) {
    return null
  }

  const resumeSeconds = entry.completed ? 0 : entry.positionSeconds ?? 0
  const episode = entry.episode

  if (episode) {
    return {
      items: [{
        kind: 'episode',
        videoId,
        title: episode.season?.show?.title ?? '',
        subtitle: episodeLine(episode.season?.number, episode),
        resumeSeconds,
        poster: still(episode.tvEpisodeId),
      }],
      startIndex: 0,
    }
  }

  return {
    items: [{
      kind: 'movie',
      videoId,
      title: entry.movie?.title ?? '',
      subtitle: '',
      resumeSeconds,
      poster: entry.movie ? movieArtworkUrl(entry.movie.movieId, 'backdrop', 'large_nocrop') : undefined,
    }],
    startIndex: 0,
  }
}

// A movie's or a show's extra: one item, its kind under its title.
export const forExtra = (extra: CinemaVideoDetail, words: IntentWords, ofShow = false): PlayIntent => ({
  items: [{
    kind: ofShow ? 'showExtra' : 'movieExtra',
    videoId: extra.videoId,
    title: extra.extraTitle || extra.fileName || words.untitled,
    subtitle: !extra.extraType || extra.extraType === 'other' ? '' : words.extraKind(extra.extraType),
    resumeSeconds: 0,
    part: extra,
  }],
  startIndex: 0,
})

// A video the library hasn't matched to a title: one item, titled by its file name.
export const forUnsorted = (entry: CinemaUnsortedVideo, words: IntentWords): PlayIntent => ({
  items: [{ kind: 'unsorted', videoId: entry.videoId, title: entry.fileName || words.untitled, subtitle: '', resumeSeconds: 0 }],
  startIndex: 0,
})
