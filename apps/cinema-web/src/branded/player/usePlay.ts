import { useCallback, useMemo } from 'react'

import { useAppDispatch } from '@cardinalapps/ui/src/hooks/useAppDispatch'
import { useStrings } from '@cardinalapps/ui/src/hooks/useStrings'
import { useLazyGetMovieQuery } from '@cardinalapps/ui/src/store/apis/cinemaMovies'
import { useLazyGetShowEpisodesQuery } from '@cardinalapps/ui/src/store/apis/cinemaShows'
import { useLazyGetCinemaVideosQuery } from '@cardinalapps/ui/src/store/apis/videos'
import { videoActions } from '@cardinalapps/ui/src/store/slices/video'
import playVideos from '@cardinalapps/ui/src/store/slices/video/thunks/playVideos'
import type {
  CinemaHistoryEntry,
  CinemaNextUpEntry,
  CinemaUnsortedVideo,
  CinemaVideoDetail,
  MovieDetail,
  TvEpisodeDetail,
  TvEpisodeListItem,
} from '@cardinalapps/ui/src/store/types/cinema'

import { toVideoSource } from '../../lib/cinemaSources'
import { forEpisode, forEpisodeRun, forExtra, forHistoryEntry, forMovie, forUnsorted, resumes } from './intents'
import type { IntentWords, PlayIntent } from './intents'
import { pending } from './pending'
import { rememberPlay, streamKind } from './runMeta'
import strings from './i18n'

// A whole show's worth of episodes, which is the widest a run can be.
const MAX_EPISODES = 500

export type PlayOptions = {
  // Which of a title's versions (`versions[n]`); the first, the primary, when left out.
  versionIndex?: number,
  // Start over: from the top of the first part, whatever the resume point says.
  fromStart?: boolean,
  // Where to start the first item instead: the same place in another version.
  resumeSeconds?: number,
}

export type EpisodeRunRequest = {
  showId: string,
  showTitle: string,
  fromEpisodeId: string,
  // Just this episode rather than it and every later one.
  only?: boolean,
  // The show's episodes in season, then number order, when the page already has them all.
  episodes?: TvEpisodeListItem[],
}

export type Play = {
  movie: (movie: MovieDetail, options?: PlayOptions) => Promise<void>,
  movieById: (movieId: string, options?: PlayOptions) => Promise<void>,
  episode: (episode: TvEpisodeDetail, options?: PlayOptions) => Promise<void>,
  episodeRun: (request: EpisodeRunRequest) => Promise<void>,
  nextUp: (entry: CinemaNextUpEntry) => Promise<void>,
  historyEntry: (entry: CinemaHistoryEntry, options?: Pick<PlayOptions, 'fromStart'>) => Promise<void>,
  extra: (extra: CinemaVideoDetail, options?: { ofShow?: boolean }) => Promise<void>,
  unsorted: (entry: CinemaUnsortedVideo) => Promise<void>,
}

const withResume = (intent: PlayIntent | null, resumeSeconds?: number): PlayIntent | null => (
  intent && resumeSeconds !== undefined
    ? { ...intent, items: intent.items.map((item, index) => (index === intent.startIndex ? { ...item, resumeSeconds } : item)) }
    : intent
)

// The version holding the resume point, else the first, as the TV picks one nobody chose.
const resumeVersion = (title: Pick<MovieDetail, 'versions' | 'resume'>): number => {
  const resume = title.resume
  if (!resumes(resume)) {
    return 0
  }

  return Math.max(0, (title.versions ?? []).findIndex((version) => version.parts.some((part) => part.videoId === resume.videoId)))
}

const statusOf = (error: unknown): number => {
  const status = (error as { status?: unknown } | null)?.status

  return typeof status === 'number' ? status : 0
}

/*
  Starts playback from a page, the way the TV's pages hand its shell an intent. The player opens at
  once with a spinner; the run is hydrated and queued behind it, and a run that can't be loaded says
  so in the player, with Retry. Each call replaces whatever was playing.
*/
export default function usePlay(): Play {
  const t = useStrings(strings)
  const dispatch = useAppDispatch()
  const [fetchVideos] = useLazyGetCinemaVideosQuery()
  const [fetchMovie] = useLazyGetMovieQuery()
  const [fetchEpisodes] = useLazyGetShowEpisodesQuery()

  const words = useMemo<IntentWords>(() => ({
    part: (title, n) => t('intent.part', { title, n }),
    extraKind: (kind) => {
      const words = kind.replace(/_/g, ' ')

      return t.dynamic(`intent.extra.${kind}`, words.charAt(0).toUpperCase() + words.slice(1))
    },
    untitled: t('intent.untitled'),
  }), [t])

  const start = useCallback(async (title: string, resolve: () => Promise<PlayIntent | null>): Promise<void> => {
    const ticket = pending.begin(title)

    // One player at a time: what was playing saves its place and goes.
    dispatch(videoActions.closeAll())
    const retry = () => {
      void start(title, resolve)
    }

    try {
      const intent = await resolve()

      if (!pending.wanted(ticket)) {
        return
      }

      const missing = intent?.items.filter((item) => !item.part).map((item) => item.videoId) ?? []
      const hydrated = missing.length ? await fetchVideos({ ids: missing }, true).unwrap() : []
      const parts = new Map<string, CinemaVideoDetail>(hydrated.map((video) => [video.videoId, video]))
      const wanted = intent?.items[intent.startIndex]
      const items = (intent?.items ?? [])
        .map((item) => ({ ...item, part: item.part ?? parts.get(item.videoId) }))
        .filter((item): item is typeof item & { part: CinemaVideoDetail } => !!item.part)

      if (!pending.wanted(ticket)) {
        return
      }

      if (!items.length) {
        pending.fail(ticket, t('load.failed'), t('load.nothing'))

        return
      }

      items.forEach((item) => rememberPlay(item.videoId, { kind: item.kind, part: item.part, movie: item.movie }))

      const playerId = await dispatch(playVideos({
        // A file the browser can't play is the server's to convert. The legacy player stays direct-play only.
        sources: items.map((item) => ({
          ...toVideoSource({
            kind: streamKind(item.kind),
            part: item.part,
            title: item.title,
            subtitle: item.subtitle || undefined,
            poster: item.poster,
            resumeAtSeconds: item.resumeSeconds > 0 ? item.resumeSeconds : undefined,
          }),
          convertible: true,
        })),
        startIndex: Math.max(0, items.findIndex((item) => item.videoId === wanted?.videoId)),
      })).unwrap()

      // Closed while the queue was being made.
      if (!pending.wanted(ticket) && playerId) {
        dispatch(videoActions.close({ playerId }))

        return
      }

      pending.end(ticket)
    } catch (error) {
      const status = statusOf(error)

      pending.fail(ticket, t('load.failed'), status > 0 ? t('load.answered', { status }) : t('load.unreachable'), retry)
    }
  }, [dispatch, fetchVideos, t])

  const movieById = useCallback((movieId: string, options: PlayOptions = {}) => start('', async () => {
    const movie = await fetchMovie({ id: movieId }, true).unwrap()

    return withResume(forMovie(movie, words, options.versionIndex ?? resumeVersion(movie), options.fromStart), options.resumeSeconds)
  }), [fetchMovie, start, words])

  const episodeRun = useCallback((request: EpisodeRunRequest) => start(request.showTitle, async () => {
    const episodes = request.episodes ?? (await fetchEpisodes(
      { id: request.showId, take: MAX_EPISODES, orderBy: 'number', order: 'ASC' },
      true,
    ).unwrap())[0]
    const ordered = [...episodes].sort((a, b) => a.seasonNumber - b.seasonNumber || a.number - b.number)

    return forEpisodeRun(ordered, ordered.findIndex((episode) => episode.tvEpisodeId === request.fromEpisodeId), request.showTitle, request.only)
  }), [fetchEpisodes, start])

  return useMemo<Play>(() => ({
    movie: (movie, options = {}) => start(movie.title, async () => withResume(forMovie(movie, words, options.versionIndex ?? resumeVersion(movie), options.fromStart), options.resumeSeconds)),
    movieById,
    episode: (episode, options = {}) => start(episode.show?.title ?? '', async () => forEpisode(episode, words, options.versionIndex ?? resumeVersion(episode), options.fromStart)),
    episodeRun,
    nextUp: (entry) => episodeRun({ showId: entry.show.tvShowId, showTitle: entry.show.title, fromEpisodeId: entry.episode.tvEpisodeId }),
    historyEntry: (entry, options = {}) => start(entry.movie?.title ?? entry.episode?.season?.show?.title ?? '', async () => withResume(forHistoryEntry(entry), options.fromStart ? 0 : undefined)),
    extra: (extra, options = {}) => start(extra.extraTitle ?? '', async () => forExtra(extra, words, options.ofShow)),
    unsorted: (entry) => start(entry.fileName, async () => forUnsorted(entry, words)),
  }), [episodeRun, movieById, start, words])
}
