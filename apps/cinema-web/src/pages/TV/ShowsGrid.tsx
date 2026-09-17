import { useState } from 'react'

import { useAppSelector } from '@cardinalapps/ui/src/hooks/useAppSelector'
import useAppUrl from '@cardinalapps/ui/src/hooks/useAppUrl'
import { useStrings } from '@cardinalapps/ui/src/hooks/useStrings'
import VirtualLayout from '@cardinalapps/ui/src/components/features/AppBase/layouts/Virtual'

import { layoutSelectors } from '@cardinalapps/ui/src/store/slices/layout'
import { librarySelectors } from '@cardinalapps/ui/src/store/slices/library'
import { tvArtworkUrl } from '@cardinalapps/ui/src/lib/mediaServer/resourceUrl'
import { useGetInfiniteShowsInfiniteQuery } from '@cardinalapps/ui/src/store/apis/cinemaShows'
import { ITEMS_PER_RTK_PAGE } from '@cardinalapps/ui/src/store/utils/infiniteScroll'

import type { TvShowListItem } from '@cardinalapps/ui/src/store/types/cinema'
import type { CommonOrderParams } from '@cardinalapps/ui/src/store/types/api'

import PosterTile from '../../components/PosterTile'
import { GENRE_ANY } from './TV'

import i18n from './i18n.json'

const ITEM_WIDTH = 200
const ITEM_HEIGHT = 348

type ShowsGridProps = {
  virtualViewName: string,
  toolbarName: string,
}

function ShowsGrid({ virtualViewName, toolbarName }: ShowsGridProps) {
  const t = useStrings(i18n)
  const appUrl = useAppUrl()
  const libraries = useAppSelector(librarySelectors.current)
  const { [toolbarName]: toolbarValues } = useAppSelector(layoutSelectors.toolbarValues)
  const { [virtualViewName]: virtualViewValues } = useAppSelector(layoutSelectors.virtualViews)
  const [initialRow] = useState(virtualViewValues?.start || 1)
  const [initialPageParam] = useState({
    take: ITEMS_PER_RTK_PAGE,
    skip: Math.floor(initialRow / ITEMS_PER_RTK_PAGE) * ITEMS_PER_RTK_PAGE,
  })

  const {
    data,
    isSuccess,
    isLoading,
    hasNextPage,
    hasPreviousPage,
    fetchNextPage,
    fetchPreviousPage,
    isFetchingNextPage,
    isFetchingPreviousPage,
  } = useGetInfiniteShowsInfiniteQuery(
    {
      orderBy: toolbarValues?.orderBy as 'title' | 'year' | 'createdAt',
      order: toolbarValues?.order as CommonOrderParams,
      artwork: true,
      ...(toolbarValues?.genre && toolbarValues.genre !== GENRE_ANY ? { genre: toolbarValues.genre as string } : {}),
      ...(toolbarValues?.q ? { q: toolbarValues.q as string } : {}),
      ...(libraries?.length ? { libraries } : {}),
    },
    {
      initialPageParam,
      refetchOnMountOrArgChange: true,
    },
  )

  const getItem = (show: TvShowListItem) => (
    <PosterTile
      key={show.tvShowId}
      testId="show-tile"
      title={show.title}
      subtitle={show.episodeCount === 1 ? t('episodes.one') : t('episodes', { count: show.episodeCount })}
      artworkSrc={show.artwork?.length ? tvArtworkUrl('show', show.tvShowId, 'poster', 'medium_nocrop') : undefined}
      to={appUrl('show', { params: { ':id': show.tvShowId } })}
      watched={!!show.episodeCount && show.watchedEpisodeCount >= show.episodeCount}
      progress={show.episodeCount ? show.watchedEpisodeCount / show.episodeCount : undefined}
    />
  )

  return (
    <VirtualLayout
      virtualViewName={virtualViewName}
      itemHeight={ITEM_HEIGHT}
      itemWidth={ITEM_WIDTH}
      data={data}
      getItem={getItem}
      isSuccess={isSuccess}
      isLoading={isLoading}
      hasNextPage={hasNextPage}
      hasPreviousPage={hasPreviousPage}
      fetchNextPage={fetchNextPage}
      fetchPreviousPage={fetchPreviousPage}
      isFetchingNextPage={isFetchingNextPage}
      isFetchingPreviousPage={isFetchingPreviousPage}
      emptyTitle={t('empty.title')}
      emptyMessage={t('empty.message')}
      data-testid="shows-grid"
    />
  )
}

export default ShowsGrid
