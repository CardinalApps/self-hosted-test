import { useEffect, useRef, useState } from 'react'
import { generatePath, useNavigate } from 'react-router-dom'
import { FilmSlateIcon } from '@cardinalapps/branding/icon'
import { useToast } from '@cardinalapps/branding/toast'
import { StateView, useLoadError } from '@cardinalapps/ui/feedback/StateView'
import { useOptionsSheet } from '@cardinalapps/ui/forms/OptionsSheet'
import type { Anchor } from '@cardinalapps/ui/forms/OptionsSheet'
import { PosterCard } from '@cardinalapps/ui/media/PosterCard'
import { Shelf } from '@cardinalapps/ui/media/Shelf'
import { useLibraryScope } from '@cardinalapps/ui/shell/AppShell'
import { gutter } from '@cardinalapps/ui/shell/Layout'
import { Entrance, staggerRows } from '@cardinalapps/ui/shell/Motion'
import { useAppSelector } from '@cardinalapps/ui/src/hooks/useAppSelector'
import { useHasCapability } from '@cardinalapps/ui/src/hooks/useHasCapability'
import { useStrings } from '@cardinalapps/ui/src/hooks/useStrings'
import { movieArtworkUrl, tvArtworkUrl } from '@cardinalapps/ui/src/lib/mediaServer/resourceUrl'
import { useGetCinemaCountsQuery, useGetMoviesQuery } from '@cardinalapps/ui/src/store/apis/cinemaMovies'
import { useDeleteCinemaHistoryEntriesMutation, useGetContinueWatchingQuery, useGetNextUpQuery } from '@cardinalapps/ui/src/store/apis/cinemaHistory'
import { useGetRecentlyAddedTvQuery } from '@cardinalapps/ui/src/store/apis/cinemaShows'
import { appSelectors } from '@cardinalapps/ui/src/store/slices/app'
import { videoSelectors } from '@cardinalapps/ui/src/store/slices/video'
import type { CinemaHistoryEntry, RecentlyAddedTvItem } from '@cardinalapps/ui/src/store/types/cinema'

import * as routes from '../../../routes'
import { usePlay } from '../../player'
import { useTabReselect } from '../../shell/navigation'
import { episodeCode, movieCard } from '../Library/cards'
import type { Card } from '../Library/cards'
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
  one that failed offers Retry in its place; when everything failed, the page says why. A shelf the
  account's roles can't read is neither asked for nor shown, so an account with movies and no TV
  (or the other way round) gets the half it may watch.
*/
const WatchNow = () => {
  const t = useStrings(strings)
  const loadError = useLoadError()
  const navigate = useNavigate()
  const play = usePlay()
  const openSheet = useOptionsSheet()
  const toast = useToast()
  const kiosk = useAppSelector(appSelectors.kioskMode)
  const canDelete = useHasCapability('CinemaHistory.Delete') && !kiosk
  const [deleteEntries] = useDeleteCinemaHistoryEntriesMutation()

  // Each time the player closes, what was watched moves to the front of Continue Watching, and the shelf goes back to show it.
  const playing = useAppSelector((state) => Object.keys(videoSelectors.players(state)).length > 0)
  const [returns, setReturns] = useState(0)
  useEffect(() => {
    if (!playing) setReturns((was) => was + 1)
  }, [playing])

  const canMovies = useHasCapability('Movies.Read')
  const canTv = useHasCapability('TVEpisodes.Read')
  const canHistory = useHasCapability('CinemaHistory.Read')

  const counts = useGetCinemaCountsQuery(undefined, { ...FRESH, skip: !canMovies })
  const cw = useGetContinueWatchingQuery(LIST, { ...FRESH, skip: !canHistory })
  const nu = useGetNextUpQuery(LIST, { ...FRESH, skip: !canHistory })
  // The Recently Added shelves are narrowed to the header's libraries, as legacy narrowed them; Continue Watching never was.
  const scope = useLibraryScope()
  const movies = useGetMoviesQuery({ orderBy: 'createdAt', order: 'DESC', ...LIST, artwork: true, libraries: scope.libraries }, { ...FRESH, skip: scope.pending || !canMovies })
  const tv = useGetRecentlyAddedTvQuery({ ...LIST, libraries: scope.libraries }, { ...FRESH, skip: scope.pending || !canTv })
  const all = [
    ...(canHistory ? [cw, nu] : []),
    ...(canMovies ? [counts, movies] : []),
    ...(canTv ? [tv] : []),
  ]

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
      const e = loadError(all[0]?.error, t('watch-now.title'))
      return <StateView kind="error" {...e} onRetry={e.retry ? refetchAll : undefined} />
    }

    const reason = (query: Query) => loadError(query.error, '').message
    const failed = (title: string, query: Query) => ({ message: t('watch-now.shelf-failed', { shelf: title, reason: reason(query) }), onRetry: () => { void query.refetch() } })
    const shelves = []

    const cwTitle = t('watch-now.continue-watching')
    const cwFailed = cw.isError ? cw : nu.isError ? nu : null
    const cwCards = cw.data && nu.data ? continueWatching(cw.data[0], nu.data[0]) : []
    const cwLoading = !cwFailed && !(cw.data && nu.data)
    if (canHistory && (cwFailed || cwCards.length || cwLoading)) {
      shelves.push(
        <Shelf
          key="cw"
          shelfId="continue-watching"
          title={cwTitle}
          shape="landscape"
          loading={cwLoading}
          resetKey={`${returns}:${cwCards[0]?.key ?? ''}`}
          retry={cwFailed ? { message: t('watch-now.shelf-failed', { shelf: cwTitle, reason: reason(cwFailed) }), onRetry: () => { void cw.refetch(); void nu.refetch() } } : undefined}
        >
          {cwCards.map((item) => <PosterCard key={item.key} {...continueCard(item)} />)}
        </Shelf>,
      )
    }

    const moviesTitle = t('watch-now.recent-movies')
    const movieRows = movies.data?.[0] ?? []
    if (canMovies && (movies.isError || movieRows.length || !movies.data)) {
      shelves.push(
        <Shelf key="movies" shelfId="recent-movies" title={moviesTitle} shape="portrait" loading={!movies.isError && !movies.data} retry={movies.isError ? failed(moviesTitle, movies) : undefined}>
          {movieRows.map((movie) => {
            const card = movieCard(movie)
            return <PosterCard key={card.cardKey} {...card} onPlay={() => { void play.movieById(movie.movieId) }} />
          })}
        </Shelf>,
      )
    }

    const tvTitle = t('watch-now.recent-tv')
    const tvRows = tv.data?.[0] ?? []
    if (canTv && (tv.isError || tvRows.length || !tv.data)) {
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
      const scoped = !libraryEmpty && scope.libraries.length > 0
      return (
        <StateView
          kind="empty"
          icon={FilmSlateIcon}
          title={t(scoped ? 'watch-now.empty.scoped.title' : 'watch-now.empty.title')}
          message={t(scoped ? 'watch-now.empty.scoped.message' : 'watch-now.empty.message')}
        />
      )
    }

    return <div className={`flex flex-col gap-l md:gap-xl ${staggerRows}`}>{shelves}</div>
  }

  const code = (season: number | null | undefined, number: number | null | undefined, endNumber?: number | null, title?: string) => {
    const c = episodeCode(season, number, endNumber)
    return title ? t('watch-now.code-title', { code: c, title }) : c
  }

  const remove = (entry: CinemaHistoryEntry, title: string) => {
    deleteEntries({ ids: [entry.playbackEntryId] }).unwrap().catch(() => {
      toast.add({
        tone: 'bad',
        title: t('watch-now.options.remove-failed'),
        body: title,
        action: { label: t('watch-now.options.retry'), onClick: () => remove(entry, title) },
      })
    })
  }

  /*
    A Continue Watching card's options: what a click does, the same from the top, the title's own
    page (where the TV's Menu key goes), and, for a viewing under way, taking it off the shelf.
  */
  const openOptions = (item: ContinueEntry, card: { title: string, subtitle: string }, page: { label: string, to: string } | null, anchor: Anchor) => {
    const heading = [card.title, card.subtitle].filter(Boolean).join(t('watch-now.options.separator'))
    const entry = item.kind === 'progress' ? item.entry : null

    openSheet({
      id: 'continue-watching',
      title: heading,
      options: [
        { id: 'play', label: t(entry ? 'watch-now.options.resume' : 'watch-now.options.play') },
        ...(entry ? [{ id: 'start-over', label: t('watch-now.options.start-over') }] : []),
        ...(page ? [{ id: 'page', label: page.label }] : []),
        ...(entry && canDelete ? [{ id: 'remove', label: t('watch-now.options.remove') }] : []),
      ],
    }, (picked) => {
      if (picked === 'page' && page) {
        navigate(page.to)
      } else if (picked === 'remove' && entry) {
        remove(entry, heading)
      } else if (picked === 'start-over' && entry) {
        void play.historyEntry(entry, { fromStart: true })
      } else if (picked === 'play') {
        void (entry ? play.historyEntry(entry) : item.kind === 'next-up' && play.nextUp(item.entry))
      }
    }, anchor)
  }

  /*
    The card opens its movie or its show, as every other card does; only its play button plays it,
    and the options button opens its options. A viewing of a file with no page plays on a click.
  */
  function continueCard(item: ContinueEntry): Card {
    if (item.kind === 'next-up') {
      const { show, episode, seasonNumber } = item.entry
      const title = show?.title ?? ''
      const subtitle = code(seasonNumber, episode?.number, episode?.endNumber, episode?.title)
      const showPage = generatePath(routes.SHOW, { id: show.tvShowId })
      return {
        cardKey: item.key,
        shape: 'landscape',
        title,
        subtitle,
        art: episode?.tvEpisodeId ? tvArtworkUrl('episode', episode.tvEpisodeId, 'still', 'small_nocrop') : null,
        badge: t('watch-now.up-next'),
        to: showPage,
        onPlay: () => { void play.nextUp(item.entry) },
        onOptions: (event) => openOptions(item, { title, subtitle }, { label: t('watch-now.options.show'), to: showPage }, event),
      }
    }

    const entry = item.entry
    const episode = entry.episode
    const playIt = () => { void play.historyEntry(entry) }

    if (episode) {
      const show = episode.season?.show
      const title = show?.title ?? ''
      const subtitle = code(episode.season?.number, episode.number, episode.endNumber, episode.title)
      const showPage = show?.tvShowId ? generatePath(routes.SHOW, { id: show.tvShowId }) : null
      const episodePage = episode.tvEpisodeId ? generatePath(routes.EPISODE, { id: episode.tvEpisodeId }) : null
      const page = episodePage
        ? { label: t('watch-now.options.episode'), to: episodePage }
        : showPage ? { label: t('watch-now.options.show'), to: showPage } : null
      return {
        cardKey: item.key,
        shape: 'landscape',
        title,
        subtitle,
        art: tvArtworkUrl('episode', episode.tvEpisodeId, 'still', 'small_nocrop'),
        progress: entry.progress,
        ...(showPage ?? episodePage ? { to: (showPage ?? episodePage) as string } : { onClick: playIt }),
        onPlay: playIt,
        onOptions: (event) => openOptions(item, { title, subtitle }, page, event),
      }
    }

    const movie = entry.movie
    const title = movie?.title ?? t('watch-now.untitled')
    const subtitle = movie?.year ? String(movie.year) : ''
    const page = movie?.movieId ? { label: t('watch-now.options.movie'), to: generatePath(routes.MOVIE, { id: movie.movieId }) } : null
    return {
      cardKey: item.key,
      shape: 'landscape',
      title,
      subtitle,
      art: movie?.movieId ? movieArtworkUrl(movie.movieId, 'backdrop', 'small_nocrop') : null,
      progress: entry.progress,
      ...(page ? { to: page.to } : { onClick: playIt }),
      onPlay: playIt,
      onOptions: (event) => openOptions(item, { title, subtitle }, page, event),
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
        ? () => { void play.episodeRun({ showId: item.show.tvShowId, fromEpisodeId: episodeId, showTitle: item.show.title ?? '', only: true }) }
        : undefined,
    }
  }

  return (
    <Entrance ready={shown.current}>
      <div data-testid="watch-now-page" className={`flex flex-1 flex-col ${gutter}`}>
        <h1 className="sr-only">{t('watch-now.title')}</h1>
        {body()}
      </div>
    </Entrance>
  )
}

export default WatchNow
