import { useRef } from 'react'
import { generatePath, useNavigate } from 'react-router-dom'
import { FilmSlateIcon } from '@cardinalapps/branding/icon'
import { StateView, useLoadError } from '@cardinalapps/ui/feedback/StateView'
import { PosterCard } from '@cardinalapps/ui/media/PosterCard'
import { Shelf } from '@cardinalapps/ui/media/Shelf'
import { gutter } from '@cardinalapps/ui/shell/Layout'
import { useStrings } from '@cardinalapps/ui/src/hooks/useStrings'
import { movieArtworkUrl, tvArtworkUrl } from '@cardinalapps/ui/src/lib/mediaServer/resourceUrl'
import { useGetCinemaCountsQuery, useGetMoviesQuery } from '@cardinalapps/ui/src/store/apis/cinemaMovies'
import { useGetContinueWatchingQuery, useGetNextUpQuery } from '@cardinalapps/ui/src/store/apis/cinemaHistory'
import { useGetRecentlyAddedTvQuery } from '@cardinalapps/ui/src/store/apis/cinemaShows'
import type { RecentlyAddedTvItem } from '@cardinalapps/ui/src/store/types/cinema'

import useEpisodeRunPlayback from '../../../hooks/useEpisodeRunPlayback'
import useHydratedPlayback from '../../../hooks/useHydratedPlayback'
import * as routes from '../../../routes'
import { useTabReselect } from '../../shell/navigation'
import { episodeCode, movieCard } from '../Library/cards'
import type { Card } from '../Library/cards'
import { usePlayMovie } from '../Library/play'
import { continueWatching, SHELF_SIZE } from './continueWatching'
import type { ContinueEntry } from './continueWatching'
import strings from './i18n'

const LIST = { take: SHELF_SIZE, skip: 0 }
// Shown again, the TV reloads its shelves: so does a fresh visit here.
const FRESH = { refetchOnMountOrArgChange: true }

type Query = { isError: boolean, isFetching: boolean, error?: unknown, refetch: () => unknown }

/*
  The first tab: Continue Watching (viewings in progress and the next episode of shows being kept up
  with), Recently Added Movies and Recently Added TV, in the TV's order. An empty shelf is left out;
  one that failed offers Retry in its place; when everything failed, the page says why.
*/
const WatchNow = () => {
  const t = useStrings(strings)
  const loadError = useLoadError()
  const navigate = useNavigate()
  const playHydrated = useHydratedPlayback()
  const playRun = useEpisodeRunPlayback()
  const playMovie = usePlayMovie()

  const counts = useGetCinemaCountsQuery(undefined, FRESH)
  const cw = useGetContinueWatchingQuery(LIST, FRESH)
  const nu = useGetNextUpQuery(LIST, FRESH)
  const movies = useGetMoviesQuery({ orderBy: 'createdAt', order: 'DESC', ...LIST, artwork: true }, FRESH)
  const tv = useGetRecentlyAddedTvQuery(LIST, FRESH)
  const all = [counts, cw, nu, movies, tv]

  // The page is built once every request has answered, as the TV builds it; after that a shelf's retry only reloads that shelf.
  const shown = useRef(false)
  const answered = all.every((query) => query.data !== undefined || query.isError)
  if (answered) shown.current = true

  const refetchAll = () => all.forEach((query) => { void query.refetch() })
  useTabReselect('watch-now', refetchAll)

  const body = () => {
    if (!shown.current) {
      return <StateView kind="loading" />
    }

    if (all.every((query) => query.isError)) {
      const e = loadError(cw.error, t('watch-now.title'))
      return <StateView kind="error" {...e} onRetry={e.retry ? refetchAll : undefined} />
    }

    const reason = (query: Query) => loadError(query.error, '').message
    const failed = (title: string, query: Query) => ({ message: t('watch-now.shelf-failed', { shelf: title, reason: reason(query) }), onRetry: () => { void query.refetch() } })
    const shelves = []

    const cwTitle = t('watch-now.continue-watching')
    const cwFailed = cw.isError ? cw : nu.isError ? nu : null
    const cwCards = cw.data && nu.data ? continueWatching(cw.data[0], nu.data[0]) : []
    const cwLoading = !cwFailed && !(cw.data && nu.data)
    if (cwFailed || cwCards.length || cwLoading) {
      shelves.push(
        <Shelf
          key="cw"
          shelfId="continue-watching"
          title={cwTitle}
          shape="landscape"
          loading={cwLoading}
          retry={cwFailed ? { message: t('watch-now.shelf-failed', { shelf: cwTitle, reason: reason(cwFailed) }), onRetry: () => { void cw.refetch(); void nu.refetch() } } : undefined}
        >
          {cwCards.map((item) => <PosterCard key={item.key} {...continueCard(item)} />)}
        </Shelf>,
      )
    }

    const moviesTitle = t('watch-now.recent-movies')
    const movieRows = movies.data?.[0] ?? []
    if (movies.isError || movieRows.length || !movies.data) {
      shelves.push(
        <Shelf key="movies" shelfId="recent-movies" title={moviesTitle} shape="portrait" loading={!movies.isError && !movies.data} retry={movies.isError ? failed(moviesTitle, movies) : undefined}>
          {movieRows.map((movie) => {
            const card = movieCard(movie)
            return <PosterCard key={card.cardKey} {...card} onPlay={() => { void playMovie(movie.movieId) }} />
          })}
        </Shelf>,
      )
    }

    const tvTitle = t('watch-now.recent-tv')
    const tvRows = tv.data?.[0] ?? []
    if (tv.isError || tvRows.length || !tv.data) {
      shelves.push(
        <Shelf key="tv" shelfId="recent-tv" title={tvTitle} shape="portrait" loading={!tv.isError && !tv.data} retry={tv.isError ? failed(tvTitle, tv) : undefined}>
          {tvRows.map((item) => {
            const card = recentTvCard(item)
            return <PosterCard key={card.cardKey} {...card} />
          })}
        </Shelf>,
      )
    }

    const c = counts.data
    const libraryEmpty = c && !c.movies && !c.episodes && !c.unsorted
    if (libraryEmpty || !shelves.length) {
      return <StateView kind="empty" icon={FilmSlateIcon} title={t('watch-now.empty.title')} message={t('watch-now.empty.message')} />
    }

    return <div className="flex flex-col gap-l md:gap-xl">{shelves}</div>
  }

  const code = (season: number | null | undefined, number: number | null | undefined, endNumber?: number | null, title?: string) => {
    const c = episodeCode(season, number, endNumber)
    return title ? t('watch-now.code-title', { code: c, title }) : c
  }

  // OK and Play play it; the options button (the TV's Menu key) opens its page.
  function continueCard(item: ContinueEntry): Card {
    if (item.kind === 'next-up') {
      const { show, episode, seasonNumber } = item.entry
      const play = () => { void playRun({ showId: show.tvShowId, fromEpisodeId: episode.tvEpisodeId, showTitle: show.title ?? '' }) }
      return {
        cardKey: item.key,
        shape: 'landscape',
        title: show?.title ?? '',
        subtitle: code(seasonNumber, episode?.number, episode?.endNumber, episode?.title),
        art: episode?.tvEpisodeId ? tvArtworkUrl('episode', episode.tvEpisodeId, 'still', 'small_nocrop') : null,
        badge: t('watch-now.up-next'),
        onClick: play,
        onPlay: play,
        onOptions: () => navigate(generatePath(routes.SHOW, { id: show.tvShowId })),
      }
    }

    const entry = item.entry
    const episode = entry.episode
    const play = () => {
      const videoId = entry.video?.videoId
      if (!videoId) return
      void playHydrated([{
        videoId,
        kind: episode ? 'episode' : 'movie',
        title: episode ? episode.title || episode.season?.show?.title || '' : entry.movie?.title ?? entry.video?.file?.relativePath ?? '',
        subtitle: episode ? episode.season?.show?.title : entry.movie?.year ? String(entry.movie.year) : undefined,
        resumeAtSeconds: entry.completed ? 0 : entry.positionSeconds,
      }])
    }
    const progress = { progress: entry.progress, onClick: play, onPlay: play }

    if (episode) {
      const show = episode.season?.show
      return {
        cardKey: item.key,
        shape: 'landscape',
        title: show?.title ?? '',
        subtitle: code(episode.season?.number, episode.number, episode.endNumber, episode.title),
        art: tvArtworkUrl('episode', episode.tvEpisodeId, 'still', 'small_nocrop'),
        ...progress,
        onOptions: () => navigate(episode.tvEpisodeId
          ? generatePath(routes.EPISODE, { id: episode.tvEpisodeId })
          : generatePath(routes.SHOW, { id: show?.tvShowId ?? '' })),
      }
    }

    const movie = entry.movie
    return {
      cardKey: item.key,
      shape: 'landscape',
      title: movie?.title ?? t('watch-now.untitled'),
      subtitle: movie?.year ? String(movie.year) : '',
      art: movie?.movieId ? movieArtworkUrl(movie.movieId, 'backdrop', 'small_nocrop') : null,
      ...progress,
      onOptions: movie?.movieId ? () => navigate(generatePath(routes.MOVIE, { id: movie.movieId })) : undefined,
    }
  }

  // OK opens the show; Play plays a lone new episode. A season or series has no one episode to play, so no play button.
  function recentTvCard(item: RecentlyAddedTvItem): Card {
    const n = item.episodeCount ?? 0
    const subtitle = item.kind === 'episode'
      ? episodeCode(item.season?.number, item.episode?.number, item.episode?.endNumber)
      : item.kind === 'season'
        ? t(n === 1 ? 'watch-now.season-new-one' : 'watch-now.season-new', { season: item.season?.number ?? '', count: n })
        : t(n === 1 ? 'watch-now.new-one' : 'watch-now.new', { count: n })
    const key = item.kind === 'episode'
      ? `episode:${item.episode?.tvEpisodeId}`
      : item.kind === 'season' ? `season:${item.show?.tvShowId}:${item.season?.number}` : `series:${item.show?.tvShowId}`
    const episodeId = item.kind === 'episode' ? item.episode?.tvEpisodeId : undefined

    return {
      cardKey: key,
      shape: 'portrait',
      title: item.show?.title ?? '',
      subtitle,
      art: item.poster ? tvArtworkUrl(item.poster.ownerType, item.poster.ownerId, 'poster', 'small_nocrop') : null,
      to: generatePath(routes.SHOW, { id: item.show.tvShowId }),
      onPlay: episodeId
        ? () => { void playRun({ showId: item.show.tvShowId, fromEpisodeId: episodeId, showTitle: item.show.title ?? '', only: true }) }
        : undefined,
    }
  }

  return (
    <div data-testid="watch-now-page" className={`flex flex-1 flex-col ${gutter}`}>
      <h1 className="sr-only">{t('watch-now.title')}</h1>
      {body()}
    </div>
  )
}

export default WatchNow
