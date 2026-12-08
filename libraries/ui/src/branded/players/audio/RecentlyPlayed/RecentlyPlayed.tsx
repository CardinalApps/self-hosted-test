import { useId } from 'react'

import { useRecentlyPlayedTracks } from '../../../../components/features/PlaybackSidebar/hooks/useRecentlyPlayedTracks'
import { useStrings } from '../../../../hooks/useStrings'
import type { MusicTrackType } from '../../../../store/apis/musicTracks'
import strings from '../PlaybackSidebar/i18n'
import { TrackLine } from '../Queue/TrackLine'

const Row = ({ track }: { track: MusicTrackType }) => (
  <li data-testid="recently-played-row" className="list-none">
    <TrackLine
      trackId={track.musicTrackId}
      title={track.title}
      artist={track.artists?.[0]?.name}
      releaseId={track.release?.id}
      duration={track.duration as number | undefined}
    />
  </li>
)

/**
 * The latest listens while nothing plays, each track once. Pressing one plays it on its own.
 * Nothing shows until there is a listen to show.
 */
export const RecentlyPlayed = () => {
  const t = useStrings(strings)
  const headingId = useId()
  const tracks = useRecentlyPlayedTracks()

  if (!tracks.length) {
    return null
  }

  return (
    <section aria-labelledby={headingId} data-testid="recently-played" className="flex flex-col gap-2xs">
      <h2 id={headingId} className="m-0 px-s type-label text-label">{t('playback-sidebar.recently-played')}</h2>
      <ol className="m-0 p-0">
        {tracks.map((track) => <Row key={track.musicTrackId} track={track} />)}
      </ol>
    </section>
  )
}
