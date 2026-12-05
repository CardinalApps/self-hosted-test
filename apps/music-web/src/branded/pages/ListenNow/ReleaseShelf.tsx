import { Shelf } from '@cardinalapps/ui/media/Shelf'
import { ReleaseCard, ReleaseCardSkeleton, ReleaseGhost } from '@cardinalapps/ui/media/music'
import useAppUrl from '@cardinalapps/ui/src/hooks/useAppUrl'
import type { MusicReleaseType } from '@cardinalapps/ui/src/store/apis/musicReleases'

import { shelfLabel } from './shelf'

const SKELETONS = 7

const SHAPE = 'square'

export type ReleaseShelfProps = {
  title: string,
  shelfId: string,
  releases: MusicReleaseType[],
  isLoading: boolean,
}

// Forty releases on a rail of covers; with none, an empty cover holds the shelf's place.
export const ReleaseShelf = ({ title, shelfId, releases, isLoading }: ReleaseShelfProps) => {
  const appUrl = useAppUrl()
  const label = <span aria-hidden="true" className={shelfLabel}>{title}</span>

  if (!isLoading && !releases.length) {
    return (
      <Shelf title={title} shape={SHAPE} shelfId={shelfId} header={label}>
        <ReleaseGhost />
      </Shelf>
    )
  }

  return (
    <Shelf title={title} shape={SHAPE} shelfId={shelfId} header={label}>
      {isLoading
        ? Array.from({ length: SKELETONS }, (_, i) => <ReleaseCardSkeleton key={i} />)
        : releases.map((release) => {
          const artistId = release.artist?.musicArtistId

          return (
            <ReleaseCard
              key={release.musicReleaseId as string}
              releaseId={release.musicReleaseId as string}
              coverId={release.id}
              title={release.title}
              to={appUrl('release', { params: { ':id': String(release.musicReleaseId ?? '') } })}
              artistName={release.artist?.name}
              artistTo={artistId ? appUrl('artist', { params: { ':id': artistId } }) : undefined}
              tracks={release.tracks as { musicTrackId?: string, trackNumber?: number }[]}
            />
          )
        })}
    </Shelf>
  )
}
