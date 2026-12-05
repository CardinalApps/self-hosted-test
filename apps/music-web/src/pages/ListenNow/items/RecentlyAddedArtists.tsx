import MusicArtist from '@cardinalapps/ui/src/components/interaction/MusicArtist'
import H3 from '@cardinalapps/ui/src/components/typography/H3'
import Shimmer from '@cardinalapps/ui/src/components/layout/Shimmer'
import { useAppSelector } from '@cardinalapps/ui/src/hooks/useAppSelector'
import useAppUrl from '@cardinalapps/ui/src/hooks/useAppUrl'
import { settingsSelectors } from '@cardinalapps/ui/src/store/slices/settings'
import { MusicArtistType } from '@cardinalapps/ui/src/store/apis/musicArtists'

import i18n from '../i18n.json'
import { useNewestArtists } from './useListenNowData'

// The most recently added artists, most recent first
function RecentlyAddedArtists() {
  const appUrl = useAppUrl()
  const { lang } = useAppSelector(settingsSelectors.current)

  const { items: artists, isLoading } = useNewestArtists()

  if (isLoading) {
    return <Shimmer />
  }

  return (
    <div className="recently-added-artists">
      <H3 className="recently-added-artists-title">{i18n['recently-added-artists.title'][lang]}</H3>
      {
        artists.length
          ? (
            <div className="recently-added-artists-grid">
              {artists.map((artist: MusicArtistType) => (
                <MusicArtist
                  key={`item-${artist.musicArtistId}`}
                  name={artist.name}
                  numReleases={artist.releases?.length || 0}
                  numTracks={artist.tracks?.length || 0}
                  link={appUrl('artist', {
                    params: {
                      ':id': artist.musicArtistId?.toString() || '',
                    },
                  })}
                />
              ))}
            </div>
          )
          : <p>{i18n['recently-added-artists.empty'][lang]}</p>
      }
    </div>
  )
}

export default RecentlyAddedArtists
