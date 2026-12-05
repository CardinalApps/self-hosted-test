import { useAppSelector } from '@cardinalapps/ui/src/hooks/useAppSelector'
import Carousel from '@cardinalapps/ui/src/components/interaction/Carousel'
import MusicRelease from '@cardinalapps/ui/src/components/interaction/MusicRelease'

import { MusicTrackType } from '@cardinalapps/ui/src/store/apis/musicTracks'
import { MusicReleaseType } from '@cardinalapps/ui/src/store/apis/musicReleases'
import { settingsSelectors } from '@cardinalapps/ui/src/store/slices/settings'
import useAppUrl from '@cardinalapps/ui/src/hooks/useAppUrl'

import i18n from '../i18n.json'
import { useNewestReleases } from './useListenNowData'

function RecentlyAddedReleases() {
  const appUrl = useAppUrl()
  const { lang } = useAppSelector(settingsSelectors.current)

  const { items: releases } = useNewestReleases()

  return (
    <Carousel
      title={i18n['recently-added-releases.title'][lang]}
      next={true}
      prev={true}
      itemWidth={'240px'}
      itemsPerSlide={2}
      gap="20px"
      items={releases.map((musicRelease: MusicReleaseType) => {
        return (
          <MusicRelease
            key={`item-${musicRelease?.musicReleaseId}`}
            tracks={musicRelease?.tracks as MusicTrackType[] || []}
            releaseId={musicRelease?.id}
            releaseTitle={musicRelease?.title}
            artistName={musicRelease?.artist?.name}
            //releaseYear={musicRelease.year}
            coverSize={{ width: 220, height: 220 }}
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
      })}
    />
  )
}

export default RecentlyAddedReleases
