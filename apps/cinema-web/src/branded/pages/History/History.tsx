import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { generatePath, useNavigate } from 'react-router-dom'
import { useSelector } from 'react-redux'
import { Button } from '@cardinalapps/branding/button'
import { Icon, ArrowClockwiseIcon, DotsThreeIcon } from '@cardinalapps/branding/icon'
import { useToast } from '@cardinalapps/branding/toast'
import { StateView, useLoadError } from '@cardinalapps/ui/feedback/StateView'
import { useOptionsSheet } from '@cardinalapps/ui/forms/OptionsSheet'
import { gutter } from '@cardinalapps/ui/shell/Layout'
import { useAppSelector } from '@cardinalapps/ui/src/hooks/useAppSelector'
import { useHasCapability } from '@cardinalapps/ui/src/hooks/useHasCapability'
import { useStrings } from '@cardinalapps/ui/src/hooks/useStrings'
import { useLazyGetCinemaVideosQuery } from '@cardinalapps/ui/src/store/apis/videos'
import {
  useDeleteCinemaHistoryEntriesMutation,
  useGetInfiniteCinemaHistoryInfiniteQuery,
} from '@cardinalapps/ui/src/store/apis/cinemaHistory'
import { appSelectors } from '@cardinalapps/ui/src/store/slices/app'
import { settingsSelectors } from '@cardinalapps/ui/src/store/slices/settings'

import useCinemaPlayback from '../../../hooks/useCinemaPlayback'
import * as routes from '../../../routes'
import { formatTimecode } from '../../../utils/duration'
import { useTabReselect } from '../../shell/navigation'
import { historyItem } from './historyItem'
import type { HistoryItem } from './historyItem'
import { HistoryRow, HistoryRowSkeleton } from './HistoryRow'
import { whenOf } from './whenLabel'
import strings from './i18n'

type Order = 'DESC' | 'ASC'

const SKELETON_ROWS = 5

/*
  The History tab (the TV's §3.7): every viewing, newest first, forty at a time as the list is
  scrolled. A row plays its viewing; the caption's and each row's options remove one, clear them
  all, or turn the order round. Removing and clearing need CinemaHistory.Delete and a server that
  isn't in kiosk mode.
*/
const History = () => {
  const t = useStrings(strings)
  const navigate = useNavigate()
  const toast = useToast()
  const openSheet = useOptionsSheet()
  const loadError = useLoadError()
  const { lang } = useSelector(settingsSelectors.current)
  const kiosk = useAppSelector(appSelectors.kioskMode)
  const canDelete = useHasCapability('CinemaHistory.Delete') && !kiosk
  const [order, setOrder] = useState<Order>('DESC')
  const [removing, setRemoving] = useState<ReadonlySet<string>>(new Set())
  const [current, setCurrent] = useState<string>()
  const top = useRef<HTMLDivElement>(null)
  const start = useRef<HTMLLIElement>(null)
  const end = useRef<HTMLLIElement>(null)
  const play = useCinemaPlayback()
  const [fetchVideos] = useLazyGetCinemaVideosQuery()
  const [deleteEntries] = useDeleteCinemaHistoryEntriesMutation()

  const {
    data, error, isFetching, isError, refetch,
    hasNextPage, isFetchingNextPage, fetchNextPage, hasPreviousPage, isFetchingPreviousPage, fetchPreviousPage,
  } = useGetInfiniteCinemaHistoryInfiniteQuery({ order, sort: 'createdAt' }, { refetchOnMountOrArgChange: true })

  const pages = data?.pages ?? []
  const items = useMemo(() => (data?.pages ?? []).flatMap((page) => page[0]).map(historyItem), [data])
  const shown = items.filter((item) => !removing.has(item.id))
  const total = Math.max(0, (pages.at(-1)?.[1] ?? 0) - (items.length - shown.length))
  const titleOf = useCallback((item: HistoryItem) => item.title || t('history.untitled'), [t])
  const orderLabel = (of: Order) => (of === 'ASC' ? t('history.order.asc') : t('history.order.desc'))

  // The TV's `onShown`: choosing the tab again goes back to newest first, at the top.
  useTabReselect('history', () => {
    setOrder('DESC')
    top.current?.scrollIntoView({ block: 'start' })
    void refetch()
  })

  // The next page as the end of the list comes near; the cache keeps four, so scrolling back up fetches the first ones again.
  useEffect(() => {
    const observer = new IntersectionObserver((seen) => {
      for (const each of seen) {
        if (!each.isIntersecting) continue
        if (each.target === end.current && !isFetchingNextPage) void fetchNextPage()
        if (each.target === start.current && !isFetchingPreviousPage) void fetchPreviousPage()
      }
    }, { rootMargin: '100% 0px' })
    if (end.current) observer.observe(end.current)
    if (start.current) observer.observe(start.current)

    return () => observer.disconnect()
  }, [hasNextPage, hasPreviousPage, isFetchingNextPage, isFetchingPreviousPage, fetchNextPage, fetchPreviousPage, shown.length])

  const facts = (item: HistoryItem) => {
    const when = whenOf(item.createdAt, new Date(), lang)
    const day = when && (when.day === 'today' ? t('history.when.today', { time: when.time })
      : when.day === 'yesterday' ? t('history.when.yesterday', { time: when.time })
        : t('history.when.date', { date: when.date, time: when.time }))

    return [day, item.watched ? t('history.watched') : t('history.stopped', { time: formatTimecode(item.positionSeconds) })]
      .filter(Boolean)
      .join('  ·  ')
  }

  // The TV's `forHistoryEntry`: from where it stopped unless it was finished; a viewing with nothing to play opens its page.
  const onPlay = useCallback(async (item: HistoryItem) => {
    const videos = item.videoId ? await fetchVideos({ ids: [item.videoId] }, true).unwrap().catch(() => null) : null
    const part = videos?.find((video) => video.videoId === item.videoId)

    if (part) {
      void play([{
        kind: item.kind,
        part,
        title: item.kind === 'episode' ? item.showTitle || titleOf(item) : titleOf(item),
        subtitle: item.kind === 'episode' ? item.episodeLine : undefined,
        resumeAtSeconds: item.watched ? 0 : item.positionSeconds,
      }])
      return
    }

    if (item.movieId) {
      navigate(generatePath(routes.MOVIE, { id: item.movieId }))
    } else if (item.showId) {
      navigate(generatePath(routes.SHOW, { id: item.showId }))
    }
  }, [fetchVideos, play, navigate, titleOf])

  const remove = (item: HistoryItem) => {
    setRemoving((was) => new Set(was).add(item.id))
    deleteEntries({ ids: [item.id] }).unwrap().catch(() => {
      setRemoving((was) => {
        const next = new Set(was)
        next.delete(item.id)
        return next
      })
      toast.add({
        tone: 'bad',
        title: t('history.remove-failed'),
        body: titleOf(item),
        action: { label: t('history.retry'), onClick: () => remove(item) },
      })
    })
  }

  const clearAll = () => {
    deleteEntries({ all: true }).unwrap().catch(() => {
      toast.add({
        tone: 'bad',
        title: t('history.clear-failed'),
        action: { label: t('history.retry'), onClick: clearAll },
      })
    })
  }

  // A second sheet once the first has closed, as the TV opens one after the other.
  const thenOpen = (next: () => void) => setTimeout(next, 0)

  const openOptions = (target?: HistoryItem) => {
    const item = target ?? shown.find((each) => each.id === current) ?? shown[0]

    openSheet({
      id: 'history',
      title: t('history.sheet.title'),
      options: [
        ...(canDelete && item ? [
          { id: 'remove', label: t('history.sheet.remove'), detail: titleOf(item) },
          { id: 'clear-all', label: t('history.sheet.clear-all') },
        ] : []),
        { id: 'sort-order', label: t('history.sheet.sort-order'), detail: orderLabel(order) },
      ],
    }, (picked) => {
      if (picked === 'remove' && item) {
        remove(item)
      } else if (picked === 'clear-all') {
        thenOpen(() => openSheet({
          id: 'clear-all',
          title: t('history.clear.title'),
          options: [
            { id: 'cancel', label: t('history.clear.cancel') },
            { id: 'clear-all', label: t('history.clear.confirm'), detail: t('history.clear.detail') },
          ],
        }, (confirmed) => { if (confirmed === 'clear-all') clearAll() }))
      } else if (picked === 'sort-order') {
        thenOpen(() => openSheet({
          id: 'sort-order',
          title: t('history.sheet.sort-order'),
          selectedId: order.toLowerCase(),
          options: [
            { id: 'desc', label: t('history.order.desc') },
            { id: 'asc', label: t('history.order.asc') },
          ],
        }, (next) => {
          const picked = next === 'asc' ? 'ASC' : 'DESC'
          if (picked !== order) {
            setOrder(picked)
            top.current?.scrollIntoView({ block: 'start' })
          }
        }))
      }
    })
  }

  const onFocus = useCallback((item: HistoryItem) => setCurrent(item.id), [])

  let body
  if (!data && (isFetching || !isError)) {
    body = (
      <ul aria-busy="true" className="m-0 flex flex-col gap-xs p-0 md:gap-s" data-testid="page-loading">
        {Array.from({ length: SKELETON_ROWS }, (_, at) => <HistoryRowSkeleton key={at} />)}
      </ul>
    )
  } else if (!data) {
    const failed = loadError(error, t('history.what'))
    body = <StateView kind="error" {...failed} onRetry={failed.retry ? () => { void refetch() } : undefined} />
  } else if (!shown.length && !hasNextPage) {
    body = <StateView kind="empty" icon={ArrowClockwiseIcon} title={t('history.empty.title')} message={t('history.empty.message')} />
  } else {
    body = (
      <>
        <div className="flex min-h-[2.5rem] items-center justify-between gap-s">
          <p data-testid="history-caption" data-total={total} data-order={order.toLowerCase()} className="m-0 truncate whitespace-pre type-body font-semibold text-text-body">
            {total === 1 ? t('history.count.one') : t('history.count.other', { count: total })}
            {'  ·  '}
            {orderLabel(order)}
          </p>
          <Button intent="ghost" size="sm" data-testid="history-options" onClick={() => openOptions()} className="shrink-0 text-text-soft">
            <Icon icon={DotsThreeIcon} className="text-[1.5em]" />
            {t('history.options')}
          </Button>
        </div>
        <ul className="m-0 flex flex-col gap-xs p-0 md:gap-s">
          {hasPreviousPage && <HistoryRowSkeleton ref={start} />}
          {shown.map((item) => (
            <HistoryRow
              key={item.id}
              item={item}
              title={titleOf(item)}
              facts={facts(item)}
              watchedLabel={t('history.watched')}
              optionsLabel={t('history.row-options', { title: titleOf(item) })}
              onPlay={(each) => { void onPlay(each) }}
              onOptions={openOptions}
              onFocus={onFocus}
            />
          ))}
          {hasNextPage && <HistoryRowSkeleton ref={end} />}
        </ul>
      </>
    )
  }

  return (
    <div ref={top} data-testid="history-page" className={`flex flex-1 flex-col gap-s pb-xl ${gutter}`}>
      <h1 className="sr-only">{t('history.title')}</h1>
      {body}
    </div>
  )
}

export default History
