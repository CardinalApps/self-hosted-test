import { useState } from 'react'

import VirtualLayout from '@cardinalapps/ui/src/components/features/AppBase/layouts/Virtual'

import { useAppSelector } from '@cardinalapps/ui/src/hooks/useAppSelector'
import { layoutSelectors } from '@cardinalapps/ui/src/store/slices/layout'
import { settingsSelectors } from '@cardinalapps/ui/src/store/slices/settings'
import { CommonOrderParams } from '@cardinalapps/ui/src/store/types/api'
import { ITEMS_PER_RTK_PAGE } from '@cardinalapps/ui/src/store/utils/infiniteScroll'
import {
  PhotoAlbumEntriesOrderBy,
  PhotoAlbumEntryType,
  useGetInfinitePhotoAlbumEntriesInfiniteQuery,
} from '@cardinalapps/ui/src/store/apis/photoAlbums'

import PhotoAlbumEntryTile, { TILE_SIZE } from './PhotoAlbumEntryTile'

import i18n from './i18n.json'

type PhotoAlbumEntriesGridProps = {
  photoAlbumId: string,
  virtualViewName: string,
  toolbarName: string,
  selectedPhotoIds: number[],
  onToggleSelected: (photoId: number) => void,
  onSetFeatured: (photoId: number) => void,
}

/**
 * The album's photos, virtualized.
 *
 * This is the first photo grid in the app; the all-photos page is expected to
 * want the same thing driven by a different query, so the only album-specific
 * things in here are the query itself and the featured callback.
 */
function PhotoAlbumEntriesGrid({
  photoAlbumId,
  virtualViewName,
  toolbarName,
  selectedPhotoIds,
  onToggleSelected,
  onSetFeatured,
}: PhotoAlbumEntriesGridProps) {
  const { lang } = useAppSelector(settingsSelectors.current)
  const { [toolbarName]: toolbarValues } = useAppSelector(layoutSelectors.toolbarValues)
  const { [virtualViewName]: virtualViewValues } = useAppSelector(layoutSelectors.virtualViews)
  const [initialRow] = useState(virtualViewValues?.start || 1)
  const initialPage = Math.floor(initialRow / ITEMS_PER_RTK_PAGE)
  const [initialPageParam] = useState({
    take: ITEMS_PER_RTK_PAGE,
    skip: initialPage * ITEMS_PER_RTK_PAGE,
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
  } = useGetInfinitePhotoAlbumEntriesInfiniteQuery(
    {
      photoAlbumId,
      orderBy: toolbarValues?.orderBy as PhotoAlbumEntriesOrderBy,
      order: toolbarValues?.order as CommonOrderParams,
    },
    {
      initialPageParam,
      refetchOnMountOrArgChange: true,
    },
  )

  const getItem = (entry: PhotoAlbumEntryType) => {
    return (
      <PhotoAlbumEntryTile
        key={`entry-${entry?.id}`}
        entry={entry}
        selected={selectedPhotoIds.includes(entry?.photo?.id)}
        selectionMode={!!selectedPhotoIds.length}
        onToggleSelected={onToggleSelected}
        onSetFeatured={onSetFeatured}
      />
    )
  }

  return (
    <VirtualLayout
      className="album-entries-grid"
      data-testid="album-entries-grid"
      virtualViewName={virtualViewName}
      itemHeight={TILE_SIZE}
      itemWidth={TILE_SIZE}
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
      emptyTitle={i18n['empty.title'][lang]}
      emptyMessage={i18n['empty.message'][lang]}
    />
  )
}

export default PhotoAlbumEntriesGrid
