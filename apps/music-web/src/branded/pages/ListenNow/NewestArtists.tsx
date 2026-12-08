import { useId } from 'react'
import { ArtistTile, ArtistTileSkeleton } from '@cardinalapps/ui/media/music'
import useAppUrl from '@cardinalapps/ui/src/hooks/useAppUrl'
import { useStrings } from '@cardinalapps/ui/src/hooks/useStrings'

import { NEWEST_ARTISTS, useNewestArtists } from '../../../pages/ListenNow/items/useListenNowData'
import { shelfLabel } from './shelf'
import strings from './i18n'

const grid = 'm-0 grid list-none grid-cols-1 gap-x-m p-0 sm:grid-cols-2 lg:grid-cols-3'

export const NewestArtistsSkeleton = () => {
  const t = useStrings(strings)

  return (
    <section aria-busy="true" className="flex min-w-0 flex-col gap-xs">
      <div className="flex min-h-[2rem] items-center"><h2 className={shelfLabel}>{t('listen-now.newest-artists')}</h2></div>
      <div className={grid}>{Array.from({ length: NEWEST_ARTISTS }, (_, i) => <ArtistTileSkeleton key={i} />)}</div>
    </section>
  )
}

// The six artists added to the library last, newest first.
export const NewestArtists = () => {
  const t = useStrings(strings)
  const appUrl = useAppUrl()
  const headingId = useId()
  const { items: artists, isLoading } = useNewestArtists()

  if (isLoading) {
    return <NewestArtistsSkeleton />
  }

  return (
    <section data-testid="shelf" data-shelf="newest-artists" aria-labelledby={headingId} className="flex min-w-0 flex-col gap-xs">
      <div className="flex min-h-[2rem] items-center">
        <h2 id={headingId} data-testid="shelf-title" className={shelfLabel}>{t('listen-now.newest-artists')}</h2>
      </div>
      {artists.length
        ? (
          <ul className={grid}>
            {artists.map((artist) => (
              <li key={artist.musicArtistId} className="min-w-0">
                <ArtistTile
                  artistId={artist.musicArtistId}
                  name={artist.name}
                  to={appUrl('artist', { params: { ':id': artist.musicArtistId?.toString() || '' } })}
                  numReleases={(artist.releases as unknown[] | undefined)?.length || 0}
                  numTracks={(artist.tracks as unknown[] | undefined)?.length || 0}
                />
              </li>
            ))}
          </ul>
        )
        : <p className="m-0 type-body text-text-soft">{t('listen-now.newest-artists.empty')}</p>}
    </section>
  )
}
