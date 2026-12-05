import { MusicTrackType } from '@cardinalapps/ui/src/store/apis/musicTracks'
import VirtualLayout from '@cardinalapps/ui/src/components/features/AppBase/layouts/Virtual'
import MusicTrack from '@cardinalapps/ui/src/components/interaction/MusicTrack'

import { useTracksInfiniteQuery } from './useTracksInfiniteQuery'

const ITEM_WIDTH = '100%'
const ITEM_HEIGHT = 61

type TracksInfiniteScrollProps = {
  virtualViewName: string,
  toolbarName: string,
}

function TracksInfiniteScroll({
  virtualViewName,
  toolbarName,
}: TracksInfiniteScrollProps) {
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
  } = useTracksInfiniteQuery(virtualViewName, toolbarName)

  const getItem = (musicTrack: MusicTrackType) => {
    return (
      <MusicTrack
        key={`item-${musicTrack?.musicTrackId}`}
        musicTrackId={musicTrack?.musicTrackId}
        trackTitle={musicTrack?.title}
        releaseTitle={musicTrack?.release?.title}
        releaseId={musicTrack?.release?.id}
        artistName={musicTrack?.artists?.[0]?.name}
        rating={musicTrack?.rating}
      />
    )
  }

  return (
    <VirtualLayout
      virtualViewName={virtualViewName}
      itemHeight={ITEM_HEIGHT}
      itemWidth={ITEM_WIDTH}
      data={data}
      gap={5}
      getItem={getItem}
      isSuccess={isSuccess}
      isLoading={isLoading}
      hasNextPage={hasNextPage}
      hasPreviousPage={hasPreviousPage}
      fetchNextPage={fetchNextPage}
      fetchPreviousPage={fetchPreviousPage}
      isFetchingNextPage={isFetchingNextPage}
      isFetchingPreviousPage={isFetchingPreviousPage}
    />
  )
}

export default TracksInfiniteScroll
