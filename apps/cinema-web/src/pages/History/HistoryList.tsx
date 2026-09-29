import { useContext, useState } from 'react'

import { RouterContext } from '@cardinalapps/ui/src/context/router'
import { useAppSelector } from '@cardinalapps/ui/src/hooks/useAppSelector'
import useAppUrl from '@cardinalapps/ui/src/hooks/useAppUrl'
import { useStrings } from '@cardinalapps/ui/src/hooks/useStrings'
import VirtualLayout from '@cardinalapps/ui/src/components/features/AppBase/layouts/Virtual'
import Button from '@cardinalapps/ui/src/components/interaction/Button'
import Icon from '@cardinalapps/ui/src/components/typography/Icon'

import { layoutSelectors } from '@cardinalapps/ui/src/store/slices/layout'
import { appSelectors } from '@cardinalapps/ui/src/store/slices/app'
import { ITEMS_PER_RTK_PAGE } from '@cardinalapps/ui/src/store/utils/infiniteScroll'
import {
  useDeleteCinemaHistoryEntriesMutation,
  useGetInfiniteCinemaHistoryInfiniteQuery,
} from '@cardinalapps/ui/src/store/apis/cinemaHistory'

import type { CinemaHistoryEntry } from '@cardinalapps/ui/src/store/types/cinema'
import type { CommonOrderParams } from '@cardinalapps/ui/src/store/types/api'

import { formatTimecode } from '../../utils/duration'
import { formatDate } from '../../utils/date'

import i18n from './i18n.json'

const ITEM_HEIGHT = 64

type HistoryListProps = {
  virtualViewName: string,
  toolbarName: string,
}

function HistoryList({ virtualViewName, toolbarName }: HistoryListProps) {
  const t = useStrings(i18n)
  const appUrl = useAppUrl()
  const { Link } = useContext(RouterContext)
  const [deleteEntries] = useDeleteCinemaHistoryEntriesMutation()
  const kioskMode = useAppSelector(appSelectors.kioskMode)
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
  } = useGetInfiniteCinemaHistoryInfiniteQuery(
    {
      order: (toolbarValues?.order as CommonOrderParams) || 'DESC',
      sort: 'createdAt',
    },
    {
      initialPageParam,
      refetchOnMountOrArgChange: true,
    },
  )

  const getItem = (entry: CinemaHistoryEntry) => {
    const show = entry.episode?.season?.show
    const isEpisode = !!entry.episode
    const title = isEpisode ? (entry.episode.title || show?.title || '') : (entry.movie?.title ?? '')
    const to = isEpisode
      ? (show ? appUrl('show', { params: { ':id': show.tvShowId } }) : undefined)
      : (entry.movie ? appUrl('movie', { params: { ':id': entry.movie.movieId } }) : undefined)

    return (
      <div className="history-row" key={entry.playbackEntryId} data-testid="history-row">
        <div className="history-row-main">
          <p className="history-row-title">
            {to && Link ? <Link to={to}>{title}</Link> : title}
          </p>
          <p className="history-row-facts">
            {[
              isEpisode
                ? t('episode-label', { season: entry.episode.season?.number ?? 0, episode: entry.episode.number })
                : null,
              show?.title,
              formatDate(entry.createdAt),
              t('position', { time: formatTimecode(entry.positionSeconds) }),
            ].filter(Boolean).join(' · ')}
          </p>
        </div>

        {!!entry.completed && (
          <span className="history-row-watched" title={t('watched')}>
            <Icon fa="fas fa-check" hoverType={null} />
          </span>
        )}

        {!kioskMode && (
          <Button
            title={t('delete')}
            data-testid="history-row-delete"
            onClick={() => deleteEntries({ ids: [entry.playbackEntryId] })}
          >
            <Icon fa="fas fa-trash" hoverType={null} />
          </Button>
        )}
      </div>
    )
  }

  return (
    <VirtualLayout
      virtualViewName={virtualViewName}
      itemHeight={ITEM_HEIGHT}
      itemWidth="100%"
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
      data-testid="history-list"
    />
  )
}

export default HistoryList
