import { MusicReleaseType } from '@cardinalapps/ui/src/store/apis/musicReleases'
import useAppUrl from '@cardinalapps/ui/src/hooks/useAppUrl'
import VirtualLayout from '@cardinalapps/ui/src/components/features/AppBase/layouts/Virtual'
import MusicRelease from '@cardinalapps/ui/src/components/interaction/MusicRelease'
import { MusicTrackType } from '@cardinalapps/ui/src/store/apis/musicTracks'

import { useReleasesInfiniteQuery } from './useReleasesInfiniteQuery'

const ITEM_WIDTH = 220
const ITEM_HEIGHT = 275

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
  } = useReleasesInfiniteQuery(virtualViewName, toolbarName)

  const getItem = (musicRelease: MusicReleaseType) => {
    return (
      <MusicRelease
        key={`item-${musicRelease?.musicReleaseId}`}
        tracks={musicRelease?.tracks as MusicTrackType[] || []}
        releaseId={musicRelease?.id}
        releaseTitle={musicRelease?.title}
        artistName={musicRelease?.artist?.name}
        //releaseYear={musicRelease.year}
        releaseLink={appUrl('release', {
          params: {
            ':id': musicRelease?.musicReleaseId?.toString() || '',
          },
        })}
        artistLink={appUrl('artist', {
          params: {
            ':id': musicRelease?.artist?.musicArtistId?.toString() || '',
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
