import type { ReactNode } from 'react'
import { Shelf } from '@cardinalapps/ui/media/Shelf'
import { TrackGhost, TrackRow, TrackRowSkeleton } from '@cardinalapps/ui/media/music'
import useAppUrl from '@cardinalapps/ui/src/hooks/useAppUrl'
import chunk from '@cardinalapps/ui/src/lib/array/chunk'
import type { MusicTrackType } from '@cardinalapps/ui/src/store/apis/musicTracks'

import { shelfLabel, trackColumns } from './shelf'

// Rows per column, as the legacy shelves page them.
const ROWS = 4

type Artist = { name?: string, musicArtistId?: string }

const TrackColumn = ({ tracks }: { tracks: MusicTrackType[] }) => {
  const appUrl = useAppUrl()

  return (
    <div className="flex flex-col">
      {tracks.map((track) => {
        const artist = track.artists?.[0] as Artist | undefined
        const releaseId = track.release?.musicReleaseId

        return (
          <TrackRow
            key={track.musicTrackId}
            trackId={track.musicTrackId}
            title={track.title}
            artistName={artist?.name ?? ''}
            artistTo={artist?.musicArtistId ? appUrl('artist', { params: { ':id': artist.musicArtistId } }) : undefined}
            releaseTitle={track.release?.title ?? ''}
            releaseTo={releaseId ? appUrl('release', { params: { ':id': releaseId } }) : undefined}
            coverId={track.release?.id}
            duration={typeof track.duration === 'number' ? track.duration : undefined}
            plays={track.playCount}
            rating={track.rating}
          />
        )
      })}
    </div>
  )
}

// A shelf's place while it loads: its heading and one column of skeleton rows.
export const TrackShelfSkeleton = ({ title }: { title: string }) => (
  <section aria-busy="true" className="flex min-w-0 flex-col gap-xs" data-testid="shelf-loading">
    <div className="flex min-h-[2rem] items-center"><h2 className={shelfLabel}>{title}</h2></div>
    <div className="flex flex-col">
      {Array.from({ length: ROWS }, (_, i) => <TrackRowSkeleton key={i} />)}
    </div>
  </section>
)

export type TrackShelfProps = {
  title: string,
  shelfId: string,
  tracks: MusicTrackType[],
  isLoading: boolean,
  aside?: ReactNode,
}

/*
  Forty tracks in columns of four that scroll sideways. With none, a ghost row holds the shelf's
  place, as legacy's does.
*/
export const TrackShelf = ({ title, shelfId, tracks, isLoading, aside }: TrackShelfProps) => {
  if (isLoading) {
    return <TrackShelfSkeleton title={title} />
  }

  if (!tracks.length) {
    return (
      <section data-testid="shelf" data-shelf={shelfId} className="flex min-w-0 flex-col gap-xs">
        <div className="flex min-h-[2rem] items-center justify-between gap-s">
          <h2 className={shelfLabel}>{title}</h2>
          {aside}
        </div>
        <TrackGhost />
      </section>
    )
  }

  return (
    <Shelf
      title={title}
      shape="square"
      columns={trackColumns}
      focus="same"
      shelfId={shelfId}
      header={<span aria-hidden="true" className={shelfLabel}>{title}</span>}
      aside={aside}
    >
      {chunk(tracks, ROWS).map((column, i) => <TrackColumn key={i} tracks={column} />)}
    </Shelf>
  )
}
