import { useState } from 'react'

import VirtualLayout from '@cardinalapps/ui/src/components/features/AppBase/layouts/Virtual'
import PhotoAlbumCard from '@cardinalapps/ui/src/components/interaction/PhotoAlbumCard'

import { useAppSelector } from '@cardinalapps/ui/src/hooks/useAppSelector'
import { layoutSelectors } from '@cardinalapps/ui/src/store/slices/layout'
import useAppUrl from '@cardinalapps/ui/src/hooks/useAppUrl'
import { CommonOrderParams } from '@cardinalapps/ui/src/store/types/api'
import { ITEMS_PER_RTK_PAGE } from '@cardinalapps/ui/src/store/utils/infiniteScroll'
import {
  PhotoAlbumType,
  PhotoAlbumsOrderBy,
  useGetInfinitePhotoAlbumsInfiniteQuery,
} from '@cardinalapps/ui/src/store/apis/photoAlbums'
import { settingsSelectors } from '@cardinalapps/ui/src/store/slices/settings'

import i18n from './i18n.json'

const ITEM_WIDTH = 200
// The card's pile of photos is square, so the row has to fit 200px of pile
// plus the metadata under it.
const ITEM_HEIGHT = 290

type PhotoAlbumsInfiniteScrollProps = {
  virtualViewName: string,
  toolbarName: string,
}

function PhotoAlbumsInfiniteScroll({
  virtualViewName,
  toolbarName,
}: PhotoAlbumsInfiniteScrollProps) {
  const appUrl = useAppUrl()
  const { lang } = useAppSelector(settingsSelectors.current)
  const { [toolbarName]: toolbarValues } = useAppSelector(layoutSelectors.toolbarValues)
  const { [virtualViewName]: virtualViewValues } = useAppSelector(layoutSelectors.virtualViews)
  const [initialRow] = useState(virtualViewValues?.start || 1)
  const initialPage = Math.floor((initialRow) / ITEMS_PER_RTK_PAGE)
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
  } = useGetInfinitePhotoAlbumsInfiniteQuery(
    {
      orderBy: toolbarValues?.orderBy as PhotoAlbumsOrderBy,
      order: toolbarValues?.order as CommonOrderParams,
    },
    {
      initialPageParam,
      refetchOnMountOrArgChange: true,
    },
  )

  const getItem = (album: PhotoAlbumType) => {
    return (
      <PhotoAlbumCard
        key={`album-${album?.photoAlbumId}`}
        name={album?.name}
        photoAlbumId={album?.photoAlbumId?.toString()}
        numEntries={album?.numEntries}
        sizeInBytes={album?.size}
        thumbnails={album?.thumbnails}
        albumLink={appUrl('photo_album', {
          params: {
            ':id': album?.photoAlbumId?.toString() || '',
          },
        })}
      />
    )
  }

  return (
    <VirtualLayout
      className="photo-albums-grid"
      data-testid="photo-albums-grid"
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
      emptyTitle={i18n['empty.title'][lang]}
      emptyMessage={i18n['empty.message'][lang]}
    />
  )
}

export default PhotoAlbumsInfiniteScroll
