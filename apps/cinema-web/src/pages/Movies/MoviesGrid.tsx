import { useMemo, useState } from 'react'

import { useAppSelector } from '@cardinalapps/ui/src/hooks/useAppSelector'
import useAppUrl from '@cardinalapps/ui/src/hooks/useAppUrl'
import { useStrings } from '@cardinalapps/ui/src/hooks/useStrings'
import VirtualLayout from '@cardinalapps/ui/src/components/features/AppBase/layouts/Virtual'
import { probeCanPlay } from '@cardinalapps/ui/src/components/features/VideoPlayer'

import { layoutSelectors } from '@cardinalapps/ui/src/store/slices/layout'
import { librarySelectors } from '@cardinalapps/ui/src/store/slices/library'
import { movieArtworkUrl } from '@cardinalapps/ui/src/lib/mediaServer/resourceUrl'
import {
  useGetInfiniteMoviesInfiniteQuery,
  useGetUnsortedVideosQuery,
} from '@cardinalapps/ui/src/store/apis/cinemaMovies'
import { useGetCinemaVideosQuery } from '@cardinalapps/ui/src/store/apis/videos'
import { ITEMS_PER_RTK_PAGE } from '@cardinalapps/ui/src/store/utils/infiniteScroll'

import type { CinemaUnsortedVideo, MovieListItem } from '@cardinalapps/ui/src/store/types/cinema'
import type { CommonOrderParams } from '@cardinalapps/ui/src/store/types/api'

import PosterTile from '../../components/PosterTile'
import useCinemaPlayback from '../../hooks/useCinemaPlayback'
import useMoviePlayback from '../../hooks/useMoviePlayback'
import { mimeTypeOf, codecStringOf } from '../../lib/cinemaSources'
import { GENRE_ANY, VIEW_UNSORTED, WATCHED_NO, WATCHED_YES } from './Movies'

import i18n from './i18n.json'

const ITEM_WIDTH = 200
const ITEM_HEIGHT = 348
const MAX_UNSORTED = 200

type MoviesGridProps = {
  virtualViewName: string,
  toolbarName: string,
}

function MoviesGrid({ virtualViewName, toolbarName }: MoviesGridProps) {
  const t = useStrings(i18n)
  const appUrl = useAppUrl()
  const play = useCinemaPlayback()
  const playMovie = useMoviePlayback()
  const libraries = useAppSelector(librarySelectors.current)
  const { [toolbarName]: toolbarValues } = useAppSelector(layoutSelectors.toolbarValues)
  const { [virtualViewName]: virtualViewValues } = useAppSelector(layoutSelectors.virtualViews)
  const [initialRow] = useState(virtualViewValues?.start || 1)
  const [initialPageParam] = useState({
    take: ITEMS_PER_RTK_PAGE,
    skip: Math.floor(initialRow / ITEMS_PER_RTK_PAGE) * ITEMS_PER_RTK_PAGE,
  })

  const showingUnsorted = toolbarValues?.view === VIEW_UNSORTED
  const watched = toolbarValues?.watched

  const movies = useGetInfiniteMoviesInfiniteQuery(
    {
      orderBy: toolbarValues?.orderBy as 'title' | 'year' | 'createdAt',
      order: toolbarValues?.order as CommonOrderParams,
      artwork: true,
      ...(toolbarValues?.genre && toolbarValues.genre !== GENRE_ANY ? { genre: toolbarValues.genre as string } : {}),
      ...(toolbarValues?.q ? { q: toolbarValues.q as string } : {}),
      ...(watched === WATCHED_YES ? { watched: true } : {}),
      ...(watched === WATCHED_NO ? { watched: false } : {}),
      ...(libraries?.length ? { libraries } : {}),
    },
    {
      initialPageParam,
      refetchOnMountOrArgChange: true,
      skip: showingUnsorted,
    },
  )

  const unsorted = useGetUnsortedVideosQuery({ take: MAX_UNSORTED, skip: 0 }, { skip: !showingUnsorted })
  const unsortedRows: CinemaUnsortedVideo[] = Array.isArray(unsorted.data) ? unsorted.data[0] : []

  /* Unsorted rows carry no codecs, so the whole (small, capped) shelf is hydrated in one request:
     it is what makes the play button and the "needs transcoding" badge possible here. */
  const unsortedIds = useMemo(() => unsortedRows.map((row) => row.videoId), [unsortedRows])
  const { data: unsortedVideos } = useGetCinemaVideosQuery(
    { ids: unsortedIds },
    { skip: !unsortedIds.length },
  )
  const unsortedById = useMemo(() => (
    Object.fromEntries((unsortedVideos ?? []).map((video) => [video.videoId, video]))
  ), [unsortedVideos])

  const getMovieItem = (movie: MovieListItem) => (
    <PosterTile
      key={movie.movieId}
      testId="movie-tile"
      title={movie.title}
      subtitle={movie.year ? String(movie.year) : undefined}
      artworkSrc={movie.artwork?.length ? movieArtworkUrl(movie.movieId, 'poster', 'medium_nocrop') : undefined}
      to={appUrl('movie', { params: { ':id': movie.movieId } })}
      watched={movie.watched}
      onPlay={() => playMovie(movie.movieId)}
    />
  )

  const getUnsortedItem = (row: CinemaUnsortedVideo) => {
    const video = unsortedById[row.videoId]
    const shape = video ? { mimeType: mimeTypeOf(video.video), codecString: codecStringOf(video.video) } : null

    return (
      <PosterTile
        key={row.videoId}
        testId="unsorted-tile"
        title={row.fileName}
        subtitle={row.relativePath}
        unplayable={!!shape && probeCanPlay(shape) === 'no'}
        onPlay={video ? () => play([{ kind: 'movie', part: video, title: row.fileName }]) : undefined}
      />
    )
  }

  if (showingUnsorted) {
    return (
      <VirtualLayout
        virtualViewName={virtualViewName}
        itemHeight={ITEM_HEIGHT}
        itemWidth={ITEM_WIDTH}
        data={{ pages: [[unsortedRows, unsorted.data?.[1] ?? 0]], pageParams: [{ take: MAX_UNSORTED, skip: 0 }] }}
        getItem={getUnsortedItem}
        isSuccess={unsorted.isSuccess}
        isLoading={unsorted.isLoading}
        hasNextPage={false}
        hasPreviousPage={false}
        fetchNextPage={() => {}}
        fetchPreviousPage={() => {}}
        isFetchingNextPage={false}
        isFetchingPreviousPage={false}
        emptyTitle={t('unsorted.empty.title')}
        emptyMessage={t('unsorted.empty.message')}
        data-testid="unsorted-grid"
      />
    )
  }

  return (
    <VirtualLayout
      virtualViewName={virtualViewName}
      itemHeight={ITEM_HEIGHT}
      itemWidth={ITEM_WIDTH}
      data={movies.data}
      getItem={getMovieItem}
      isSuccess={movies.isSuccess}
      isLoading={movies.isLoading}
      hasNextPage={movies.hasNextPage}
      hasPreviousPage={movies.hasPreviousPage}
      fetchNextPage={movies.fetchNextPage}
      fetchPreviousPage={movies.fetchPreviousPage}
      isFetchingNextPage={movies.isFetchingNextPage}
      isFetchingPreviousPage={movies.isFetchingPreviousPage}
      emptyTitle={t('empty.title')}
      emptyMessage={t('empty.message')}
      data-testid="movies-grid"
    />
  )
}

export default MoviesGrid
