import { useState } from 'react'
import { useStore } from 'react-redux'
import { useAppSelector } from '@cardinalapps/ui/src/hooks/useAppSelector'
import { layoutSelectors } from '@cardinalapps/ui/src/store/slices/layout'
import { useGetInfiniteMusicHistoryInfiniteQuery } from '@cardinalapps/ui/src/store/apis/musicHistory'
import { CommonOrderParams } from '@cardinalapps/ui/src/store/types/api'
import { ITEMS_PER_RTK_PAGE } from '@cardinalapps/ui/src/store/utils/infiniteScroll'

/**
 * The History page's infinite query: in its toolbar's saved order, refetched on every visit, and
 * starting on the page that holds the first row the saved view showed (the paging itself is the
 * virtual list's).
 */
export const useHistoryInfiniteQuery = (virtualViewName: string, toolbarName: string) => {
  const { [toolbarName]: toolbarValues } = useAppSelector(layoutSelectors.toolbarValues)
  const store = useStore()
  // Read once, not selected: the saved view changes on every scroll frame.
  const [initialRow] = useState(() => layoutSelectors.virtualViews(store.getState() as never)?.[virtualViewName]?.start || 1)
  const initialPage = Math.floor((initialRow) / ITEMS_PER_RTK_PAGE)
  const [initialPageParam] = useState({
    take: ITEMS_PER_RTK_PAGE,
    skip: initialPage * ITEMS_PER_RTK_PAGE,
  })

  return useGetInfiniteMusicHistoryInfiniteQuery(
    {
      order: toolbarValues?.order as CommonOrderParams,
    },
    {
      initialPageParam,
      refetchOnMountOrArgChange: true,
    },
  )
}
