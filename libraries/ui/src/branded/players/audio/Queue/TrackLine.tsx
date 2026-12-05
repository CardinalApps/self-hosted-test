import { useLayoutEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Icon } from '@cardinalapps/branding/icon'

import { useTrackPlayback } from '../../../../components/interaction/MusicTrack/useTrackPlayback'
import { useReleaseCover } from '../../../../hooks/useReleaseCover'
import { PlayToggle } from '../../../media/music/playback'
import { timecode } from '../../../players/timecode'
import { MusicNoteIcon } from '../../../shell/Glyphs'

// The sidebar's rows are this tall, which the queue's windowing counts on.
export const TRACK_LINE_HEIGHT = 48

export type TrackLineProps = {
  trackId: string,
  title?: string,
  artist?: string,
  // The release whose cover leads the row (its numeric `id`).
  releaseId?: string | number,
  duration?: number,
  // Replaces Play's new queue of this track alone: a queue row's jump to itself.
  onPlay?: () => void,
  // At the row's end: a queue row's drag handle.
  end?: ReactNode,
}

/*
  A neutral tile until the cover is in, then the cover fading in over it; the note only once the
  release turns out to have none. No glyph flashes while a row's track or cover is on its way.
*/
const Cover = ({ releaseId }: { releaseId?: string | number }) => {
  const [src, { coverIsLoading }] = useReleaseCover(releaseId ?? (null as unknown as string))
  const [failed, setFailed] = useState<string | null>(null)
  const [loaded, setLoaded] = useState<string | null>(null)
  const img = useRef<HTMLImageElement>(null)

  useLayoutEffect(() => {
    if (src && img.current?.complete && img.current.naturalWidth > 0) {
      setLoaded(src)
    }
  }, [src])

  if (releaseId !== undefined && !coverIsLoading && (!src || failed === src)) {
    return (
      <span className="grid size-full place-items-center text-text-soft">
        <Icon icon={MusicNoteIcon} />
      </span>
    )
  }

  if (!src) {
    return null
  }

  return (
    <img
      ref={img}
      src={src}
      alt=""
      draggable={false}
      onLoad={() => setLoaded(src)}
      onError={() => setFailed(src)}
      className={`size-full object-cover transition-opacity duration-fast ease-standard motion-reduce:transition-none ${loaded === src ? 'opacity-100' : 'opacity-0'}`}
    />
  )
}

/*
  One quiet line of the sidebar, drawn as the library's track rows are: the cover, which turns into
  the play button on hover and focus; the title over the artist; the length. The track that plays
  is the red one, its cover dimmed under the level bars.
*/
export const TrackLine = ({ trackId, title, artist, releaseId, duration, onPlay, end }: TrackLineProps) => {
  const playback = useTrackPlayback({ idToPlay: trackId, onPlayClick: onPlay })
  const { status } = playback
  const current = status !== 'idle'

  return (
    <div
      data-slot="track-line"
      data-status={status}
      aria-current={current ? 'true' : undefined}
      onDoubleClick={playback.onDoubleClick}
      className="group/row flex h-[3rem] items-center gap-xs px-s transition-colors duration-fast ease-standard hover:bg-surface-hover motion-reduce:transition-none"
    >
      <span className="relative grid size-[2.25rem] shrink-0 place-items-center bg-surface-hover">
        <span className={`absolute inset-0 overflow-hidden transition-opacity duration-fast ease-standard motion-reduce:transition-none ${current ? 'opacity-25' : 'group-hover/row:opacity-25 group-has-[button:focus-visible]/row:opacity-25'}`}>
          <Cover releaseId={releaseId} />
        </span>
        <PlayToggle
          playback={playback}
          title={title ?? ''}
          rest={null}
          reveal="group-hover/row:opacity-100 group-has-[button:focus-visible]/row:opacity-100"
          conceal="group-hover/row:opacity-0 group-has-[button:focus-visible]/row:opacity-0"
          className="size-full"
          data-testid="track-line-play"
        />
      </span>
      <span className="flex min-w-0 flex-1 flex-col leading-tight">
        <span className={`truncate type-body-s font-medium ${status === 'playing' ? 'text-primary' : 'text-text'}`}>{title ?? ' '}</span>
        <span className="truncate type-body-s text-text-soft">{artist ?? ' '}</span>
      </span>
      {duration ? <span className="shrink-0 type-body-s tabular-nums text-text-soft">{timecode(duration)}</span> : null}
      {end}
    </div>
  )
}
