import { memo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Skeleton } from '@cardinalapps/branding/skeleton'
import { Icon } from '@cardinalapps/branding/icon'

import { useStrings } from '../../../../hooks/useStrings'
import { useReleaseCover } from '../../../../hooks/useReleaseCover'
import { useTrackPlayback } from '../../../../components/interaction/MusicTrack/useTrackPlayback'
import { focusRing } from '../../../shell/Layout'
import { MusicNoteIcon } from '../../../shell/Glyphs'
import { timecode } from '../../../players/timecode'
import { PlayToggle } from '../playback'
import { TrackRating } from './TrackRating'

import strings from '../i18n'

export type TrackRowProps = {
  // The track's `musicTrackId`.
  trackId: string,
  title: string,
  // A release's track number. Given, it leads the row in place of the cover.
  number?: number,
  artistName?: string,
  artistTo?: string,
  releaseTitle?: string,
  releaseTo?: string,
  // In seconds. Unknown, its cell stays and is empty, so the row's columns line up with its neighbours'.
  duration?: number | null,
  plays?: number,
  rating?: number | null,
  // Set false for a row that can't be rated (the queue's).
  canRate?: boolean,
  // The release whose cover leads the row (its numeric `id`, as `useReleaseCover` takes it). Without one, a note glyph.
  coverId?: string | number | null,
  // A cover URL that takes the place of fetching one, for stories and tests.
  art?: string | null,
  // Every track Play queues, in order, this one among them. This track alone by default.
  queueIds?: string[],
  // Replaces Play's new queue, e.g. a jump within the current queue. Pause is unaffected.
  onPlay?: () => void,
  selected?: boolean,
  // A track that can't be played: dimmed, inert, and said so.
  unavailable?: boolean,
  className?: string,
  'data-testid'?: string,
}

const reveal = 'group-hover/row:opacity-100 group-focus-within/row:opacity-100 pointer-coarse:opacity-100'
const revealPlay = 'group-hover/row:opacity-100 group-has-[button:focus-visible]/row:opacity-100'
const concealRest = 'group-hover/row:opacity-0 group-has-[button:focus-visible]/row:opacity-0'
const concealUnrated = 'opacity-0 group-hover/row:opacity-100 group-focus-within/row:opacity-100 pointer-coarse:opacity-100'

const Cover = ({ coverId, art }: { coverId?: string | number | null, art?: string | null }) => {
  const [fetched] = useReleaseCover(art === undefined && coverId ? coverId : null)
  const src = art === undefined ? fetched : art
  const [failed, setFailed] = useState<string | null>(null)

  if (!src || failed === src) {
    return (
      <span className="grid size-full place-items-center bg-ground-low text-text-soft">
        <Icon icon={MusicNoteIcon} />
      </span>
    )
  }

  return <img src={src} alt="" loading="lazy" decoding="async" draggable={false} onError={() => setFailed(src)} className="size-full object-cover" />
}

/*
  One track on one line: its cover or number, title, artist, release and length. At rest a row
  shows little; hovering or focusing it brings up the play button, the plays and the rating, which
  stay out on touch screens. The track that is playing is the only red on the list.
*/
const TrackRowView = ({
  trackId, title, number, artistName, artistTo, releaseTitle, releaseTo, duration, plays, rating, canRate = true,
  coverId, art, queueIds, onPlay, selected, unavailable, className, 'data-testid': testId = 'track-row',
}: TrackRowProps) => {
  const t = useStrings(strings)
  const playback = useTrackPlayback({ ids: queueIds, idToPlay: trackId, onPlayClick: onPlay })
  const { status } = playback
  const current = status === 'playing' || status === 'paused' || status === 'loading'
  const name = title || t('music-kit.untitled')
  const hasNumber = typeof number === 'number' && number > 0

  const link = `text-inherit no-underline hover:text-text hover:underline ${focusRing}`
  const artist = artistName && (artistTo && !unavailable ? <Link to={artistTo} className={link}>{artistName}</Link> : artistName)
  const release = releaseTitle && (releaseTo && !unavailable ? <Link to={releaseTo} className={link}>{releaseTitle}</Link> : releaseTitle)

  return (
    <div
      data-slot="track-row"
      data-testid={testId}
      data-track-id={trackId}
      data-status={status}
      data-selected={selected || undefined}
      data-unavailable={unavailable || undefined}
      aria-current={current ? 'true' : undefined}
      onDoubleClick={unavailable ? undefined : playback.onDoubleClick}
      className={[
        'group/row relative flex h-[3rem] min-w-0 items-center gap-s px-xs select-none',
        'transition-colors duration-fast ease-standard motion-reduce:transition-none',
        unavailable ? 'text-disabled' : 'hover:bg-surface-hover',
        selected ? 'bg-surface-hover before:absolute before:inset-y-0 before:start-0 before:w-(--cb-rule-row) before:bg-text' : '',
        className ?? '',
      ].join(' ')}
    >
      <span className={`relative grid size-[2.5rem] shrink-0 place-items-center overflow-hidden ${hasNumber ? '' : 'bg-ground-low'}`}>
        {!hasNumber && (
          <span className={`absolute inset-0 transition-opacity duration-fast ease-standard motion-reduce:transition-none ${unavailable ? 'opacity-40' : ''} ${current ? 'opacity-25' : 'group-hover/row:opacity-25 group-has-[button:focus-visible]/row:opacity-25'}`}>
            <Cover coverId={coverId} art={art} />
          </span>
        )}
        <PlayToggle
          playback={playback}
          title={name}
          disabled={unavailable}
          rest={hasNumber ? <span className="type-body-s tabular-nums text-text-soft">{number}</span> : null}
          reveal={revealPlay}
          conceal={concealRest}
          className="size-full focus-visible:outline-offset-[calc(var(--cb-interaction-focus-width)*-1)]"
          data-testid="track-row-play"
        />
      </span>

      <span className="flex min-w-0 flex-[3] flex-col justify-center leading-tight md:flex-row md:items-center md:justify-start">
        <span title={name} className={`truncate type-body ${status === 'playing' ? 'text-primary' : unavailable ? '' : 'text-text'}`}>
          {name}
          {unavailable && <span className="sr-only">, {t('music-kit.unavailable')}</span>}
        </span>
        {(artist || release) && (
          <span className="truncate type-body-s text-text-soft md:hidden">
            {artist}
            {artist && release && ' · '}
            {release}
          </span>
        )}
      </span>

      {artistName !== undefined && <span title={artistName} className="hidden min-w-0 flex-[2] truncate type-body-s text-text-soft md:block">{artist}</span>}
      {releaseTitle !== undefined && <span title={releaseTitle} className="hidden min-w-0 flex-[2] truncate type-body-s text-text-soft lg:block">{release}</span>}

      {canRate && (
        <TrackRating trackId={trackId} title={name} rating={rating} concealUnrated={concealUnrated} disabled={unavailable} className="shrink-0" />
      )}

      <span
        title={plays !== undefined ? t(plays === 1 ? 'music-kit.plays.one' : 'music-kit.plays.other', { num: plays }) : undefined}
        className={`hidden w-[3ch] shrink-0 text-end type-body-s tabular-nums text-text-soft opacity-0 md:block ${reveal}`}
      >
        {plays !== undefined && (
          <>
            <span className="sr-only">{t(plays === 1 ? 'music-kit.plays.one' : 'music-kit.plays.other', { num: plays })}</span>
            <span aria-hidden="true">{plays}</span>
          </>
        )}
      </span>

      <span className="w-[5ch] shrink-0 text-end type-body-s tabular-nums text-text-soft">{typeof duration === 'number' ? timecode(duration) : null}</span>
    </div>
  )
}

export const TrackRow = memo(TrackRowView)

export type TrackRowSkeletonProps = {
  // Lead with a number's place rather than a cover's.
  numbered?: boolean,
  className?: string,
}

// A row's place while its page loads: the same height, so a list doesn't jump when it comes.
export const TrackRowSkeleton = ({ numbered, className }: TrackRowSkeletonProps) => (
  <div data-slot="track-row-skeleton" aria-hidden="true" className={`flex h-[3rem] items-center gap-s px-xs ${className ?? ''}`}>
    <span className="grid size-[2.5rem] shrink-0 place-items-center">
      {numbered ? <Skeleton className="block h-[0.75em] w-[1.5ch]" /> : <Skeleton className="block size-full" />}
    </span>
    <Skeleton className="block h-[0.75em] flex-[3]" />
    <Skeleton className="hidden h-[0.75em] flex-[2] md:block" />
    <span className="w-[5ch] shrink-0" />
  </div>
)

export type TrackGhostProps = {
  // Replaces the line where a title would be.
  label?: string,
  className?: string,
}

// A track that isn't there, as an empty list's stand-in: the shape of a row, drawn faint and inert.
export const TrackGhost = ({ label, className }: TrackGhostProps) => {
  const t = useStrings(strings)

  return (
    <div data-slot="track-ghost" data-testid="track-ghost" className={`flex h-[3rem] items-center gap-s px-xs text-text-soft ${className ?? ''}`}>
      <span aria-hidden="true" className="size-[2.5rem] shrink-0 border-solid border-(length:--cb-rule-row) border-rule" />
      <span className="truncate type-body">{label ?? t('music-kit.ghost.track')}</span>
    </div>
  )
}
