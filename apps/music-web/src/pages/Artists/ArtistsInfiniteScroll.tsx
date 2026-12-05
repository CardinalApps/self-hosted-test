import { MusicArtistType } from '@cardinalapps/ui/src/store/apis/musicArtists'
import useAppUrl from '@cardinalapps/ui/src/hooks/useAppUrl'
import VirtualLayout from '@cardinalapps/ui/src/components/features/AppBase/layouts/Virtual'
import MusicArtist from '@cardinalapps/ui/src/components/interaction/MusicArtist'

import { useArtistsInfiniteQuery } from './useArtistsInfiniteQuery'

const ITEM_WIDTH = '100%'
const ITEM_HEIGHT = 90

type TracksInfiniteScrollProps = {
  virtualViewName: string,
  toolbarName: string,
}

function ReleasesInfiniteScroll({
  virtualViewName,
  toolbarName,
}: TracksInfiniteScrollProps) {
  const appUrl = useAppUrl()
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
  } = useArtistsInfiniteQuery(virtualViewName, toolbarName)

  const getItem = (musicArtist: MusicArtistType) => {
    return (
      <MusicArtist
        key={`item-${musicArtist?.musicArtistId}`}
        name={musicArtist?.name}
        numReleases={musicArtist?.releases?.length || 0}
        numTracks={musicArtist?.tracks?.length || 0}
        link={appUrl('artist', {
          params: {
            ':id': musicArtist?.musicArtistId?.toString() || '',
          },
        })}
      />
    )
  }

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
    />
  )
}

export default ReleasesInfiniteScroll
