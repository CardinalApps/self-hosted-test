import { Shelf } from '@cardinalapps/ui/media/Shelf'
import { TrackRow, TrackRowSkeleton } from '@cardinalapps/ui/media/music'
import useAppUrl from '@cardinalapps/ui/src/hooks/useAppUrl'
import chunk from '@cardinalapps/ui/src/lib/array/chunk'
import type { MusicTrackType } from '@cardinalapps/ui/src/store/apis/musicTracks'

import { EmptyShelf } from './EmptyShelf'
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

const label = (title: string, hint?: string) => <span aria-hidden="true" title={hint} className={shelfLabel}>{title}</span>

// A shelf's place while it loads, laid out as the loaded shelf is: its heading and columns of rows.
export const TrackShelfSkeleton = ({ title, shelfId, rows = ROWS }: { title: string, shelfId: string, rows?: number }) => (
  <Shelf
    title={title}
    shape="square"
    columns={trackColumns}
    shelfId={shelfId}
    header={label(title)}
    loading
    skeletons={2}
    skeleton={<div className="flex flex-col">{Array.from({ length: rows }, (_, i) => <TrackRowSkeleton key={i} />)}</div>}
  />
)

export type TrackShelfProps = {
  title: string,
  shelfId: string,
  tracks: MusicTrackType[],
  isLoading: boolean,
  // The one line an empty shelf shows.
  empty: string,
  // What the label means, on hover: Hot Tracks' rule.
  hint?: string,
  // Rows in a loading column, as many as the loaded shelf is likely to show.
  skeletonRows?: number,
}

// Forty tracks in columns of four that scroll sideways; with none, one quiet line.
export const TrackShelf = ({ title, shelfId, tracks, isLoading, empty, hint, skeletonRows }: TrackShelfProps) => {
  if (isLoading) {
    return <TrackShelfSkeleton title={title} shelfId={shelfId} rows={skeletonRows} />
  }

  if (!tracks.length) {
    return <EmptyShelf title={title} shelfId={shelfId} hint={hint}>{empty}</EmptyShelf>
  }

  return (
    <Shelf
      title={title}
      shape="square"
      columns={trackColumns}
      focus="same"
      shelfId={shelfId}
      header={label(title, hint)}
    >
      {chunk(tracks, ROWS).map((column, i) => <TrackColumn key={i} tracks={column} />)}
    </Shelf>
  )
}
