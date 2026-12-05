import { useEffect, useLayoutEffect, useState } from 'react'
import type { Virtualizer } from '@tanstack/react-virtual'

import { layoutActions, layoutSelectors } from '../store/slices/layout'
import type { VirtualView } from '../store/slices/layout'
import { ITEMS_PER_RTK_PAGE } from '../store/utils/infiniteScroll'
import { useAppDispatch } from './useAppDispatch'
import { useAppSelector } from './useAppSelector'

/**
 * The data of an RTK infinite query over a paginated `[items, total]` endpoint.
 */
export type InfinitePages<T> = {
  pages: [T[], number][],
  pageParams: { skip?: number, take?: number }[],
}

export const rowCount = (totalItems: number, itemsPerRow: number) => Math.ceil(totalItems / itemsPerRow)

/**
 * The cached items that belong in a row. `skip` is where the cached window starts in the whole
 * list; a row outside the window has none until its page loads.
 */
export const itemsOfRow = <T>(cached: T[], skip: number, rowIndex: number, itemsPerRow: number): T[] => {
  const startIndex = (rowIndex * itemsPerRow) - skip
  if (startIndex < 0) {
    return []
  }
  return cached.slice(startIndex, Math.min(startIndex + itemsPerRow, cached.length))
}

/**
 * The 1-based items that the visible rows (also 1-based) hold, as `virtualViews` stores them.
 */
export const itemRange = (startRow: number, endRow: number, itemsPerRow: number, totalItems: number) => ({
  start: startRow - 1 <= 0 ? 1 : ((startRow - 1) * itemsPerRow) + 1,
  end: Math.min(endRow * itemsPerRow, totalItems),
})

type PageTriggerInput = {
  firstRow: number,
  lastRow: number,
  itemsPerRow: number,
  leadingSkip: number,
  trailingSkip: number,
}

/**
 * Whether the visible rows have reached the last cached page (fetch the next one) or come before
 * the first (fetch the previous one), which keeps one page of overflow in each direction.
 */
export const pagesToFetch = ({ firstRow, lastRow, itemsPerRow, leadingSkip, trailingSkip }: PageTriggerInput) => ({
  next: lastRow > Math.floor(leadingSkip / itemsPerRow),
  previous: firstRow < Math.floor(trailingSkip / itemsPerRow),
})

/**
 * The page to start an infinite query on, so that it holds the first item of a saved view.
 */
export const pageParamForView = (view: Pick<VirtualView, 'start'> | undefined, take = ITEMS_PER_RTK_PAGE) => ({
  take,
  skip: Math.floor(Math.max((view?.start || 1) - 1, 0) / take) * take,
})

type VirtualRowsOptions<T> = {
  virtualViewName: string,
  data: InfinitePages<T> | undefined,
  itemsPerRow: number,
}

/**
 * The row math of a virtual list over an RTK infinite query: how many rows, which cached items
 * each row holds, and an `onChange` for the virtualizer that saves the view under its name in the
 * `layout` slice. Pair it with `useVirtualPaging`, which takes the virtualizer this configures.
 */
export const useVirtualRows = <T>({ virtualViewName, data, itemsPerRow }: VirtualRowsOptions<T>) => {
  const dispatch = useAppDispatch()
  const { [virtualViewName]: virtualView } = useAppSelector(layoutSelectors.virtualViews)
  const [initialOffset] = useState(virtualView?.offset || 0)

  const { pages = [], pageParams = [] } = data || {}
  const cachedItems = pages.flatMap((res) => res[0])
  const totalItems = pages?.[0]?.[1] || 0
  const leadingSkip = pageParams[pageParams.length - 1]?.skip ?? 0
  const trailingSkip = pageParams[0]?.skip ?? 0
  const numRows = rowCount(totalItems, itemsPerRow)

  const onChange = (instance: Pick<Virtualizer<Element | Window, Element>, 'range' | 'scrollOffset'>) => {
    const { start, end } = itemRange(instance?.range?.startIndex + 1, instance?.range?.endIndex + 1, itemsPerRow, totalItems)
    dispatch(layoutActions.setVirtualView({
      name: virtualViewName,
      value: {
        start,
        end,
        offset: instance.scrollOffset ?? 0,
        total: totalItems,
      },
    }))
  }

  return {
    cachedItems,
    totalItems,
    numRows,
    leadingSkip,
    trailingSkip,
    initialOffset,
    itemsPerRow,
    getRowItems: (rowIndex: number) => itemsOfRow(cachedItems, trailingSkip, rowIndex, itemsPerRow),
    onChange,
  }
}

export type VirtualRows<T> = ReturnType<typeof useVirtualRows<T>>

export type VirtualPagingOptions = {
  isSuccess: boolean,
  hasNextPage: boolean,
  hasPreviousPage: boolean,
  fetchNextPage: () => void,
  fetchPreviousPage: () => void,
  isFetchingNextPage: boolean,
  isFetchingPreviousPage: boolean,
}

/**
 * As the virtualizer scrolls, keep just enough query data in memory to render its rows: one page
 * of overflow in each direction. Once the query has loaded, scroll back to the saved offset.
 *
 * For the first load to land on the saved rows, the query must start on the page that holds them
 * (`pageParamForView`), or reinitialize from its cache.
 */
export const useVirtualPaging = <T>(
  virtualizer: Pick<Virtualizer<Element | Window, Element>, 'getVirtualItems' | 'scrollToOffset'>,
  rows: VirtualRows<T>,
  {
    isSuccess,
    hasNextPage,
    hasPreviousPage,
    fetchNextPage,
    fetchPreviousPage,
    isFetchingNextPage,
    isFetchingPreviousPage,
  }: VirtualPagingOptions,
) => {
  const { cachedItems, totalItems, itemsPerRow, leadingSkip, trailingSkip, initialOffset } = rows

  useEffect(() => {
    const virtualItems = [...virtualizer.getVirtualItems()]
    const firstItem = virtualItems[0]
    const lastItem = virtualItems[virtualItems.length - 1]

    if (!firstItem || virtualItems.length >= totalItems) {
      return
    }

    const fetch = pagesToFetch({ firstRow: firstItem.index, lastRow: lastItem.index, itemsPerRow, leadingSkip, trailingSkip })

    if (fetch.next && hasNextPage && !isFetchingNextPage) {
      fetchNextPage()
    }

    if (fetch.previous && hasPreviousPage && !isFetchingPreviousPage) {
      fetchPreviousPage()
    }
  }, [
    hasNextPage,
    hasPreviousPage,
    fetchNextPage,
    fetchPreviousPage,
    isFetchingNextPage,
    isFetchingPreviousPage,
    cachedItems.length,
    virtualizer.getVirtualItems(),
  ])

  useLayoutEffect(() => {
    setTimeout(() => {
      virtualizer.scrollToOffset(initialOffset)
    }, 20)
  }, [isSuccess])
}
