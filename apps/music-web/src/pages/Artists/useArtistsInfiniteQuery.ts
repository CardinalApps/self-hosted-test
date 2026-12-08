import { useState } from 'react'
import { useStore } from 'react-redux'
import { useAppSelector } from '@cardinalapps/ui/src/hooks/useAppSelector'
import { layoutSelectors } from '@cardinalapps/ui/src/store/slices/layout'
import {
  MusicAritstsOrderBy,
  useGetInfiniteMusicArtistsInfiniteQuery,
} from '@cardinalapps/ui/src/store/apis/musicArtists'
import { CommonOrderParams } from '@cardinalapps/ui/src/store/types/api'
import { ITEMS_PER_RTK_PAGE } from '@cardinalapps/ui/src/store/utils/infiniteScroll'
import { librarySelectors } from '@cardinalapps/ui/src/store/slices/library'

/**
 * The Artists page's infinite query: sorted by its toolbar's saved values, filtered by the chosen
 * libraries, and starting on the page that holds the first row the saved view showed (the paging
 * itself is the virtual list's).
 */
export const useArtistsInfiniteQuery = (virtualViewName: string, toolbarName: string) => {
  const libraries = useAppSelector(librarySelectors.current)
  const { [toolbarName]: toolbarValues } = useAppSelector(layoutSelectors.toolbarValues)
  const store = useStore()
  // Read once, not selected: the saved view changes on every scroll frame.
  const [initialRow] = useState(() => layoutSelectors.virtualViews(store.getState() as never)?.[virtualViewName]?.start || 1)
  const initialPage = Math.floor((initialRow) / ITEMS_PER_RTK_PAGE)
  const [initialPageParam] = useState({
    take: ITEMS_PER_RTK_PAGE,
    skip: initialPage * ITEMS_PER_RTK_PAGE,
  })

  return useGetInfiniteMusicArtistsInfiniteQuery(
    {
      orderBy: toolbarValues?.orderBy as MusicAritstsOrderBy,
      order: toolbarValues?.order as CommonOrderParams,
      ...(libraries?.length ? { libraries } : {}),
    },
    {
      initialPageParam,
      refetchOnMountOrArgChange: true,
    },
  )
}
