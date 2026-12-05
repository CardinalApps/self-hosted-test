import { memo, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from '@cardinalapps/branding/icon'
import { Skeleton } from '@cardinalapps/branding/skeleton'

import { useStrings } from '../../../../hooks/useStrings'
import { useReleaseCover } from '../../../../hooks/useReleaseCover'
import type { ReleaseCoverSize } from '../../../../hooks/useReleaseCover'
import { useTrackPlayback } from '../../../../components/interaction/MusicTrack/useTrackPlayback'
import { releaseCardPlayIds } from '../../../../components/interaction/MusicRelease/releaseCard'
import { cardFocus, focusRing } from '../../../shell/Layout'
import { VinylRecordIcon } from '../../../shell/Glyphs'
import { PlayToggle } from '../playback'

import strings from '../i18n'

export type ReleaseCardProps = {
  // The release's `musicReleaseId`, for tests and keys.
  releaseId: string,
  // Its numeric `id`, which `useReleaseCover` takes. Without one (or with `hasArtwork` false) no cover is fetched.
  coverId?: string | number | null,
  hasArtwork?: boolean,
  title: string,
  // The release's route.
  to?: string,
  artistName?: string,
  artistTo?: string,
  year?: string | number,
  // What Play queues: the release's tracks, played in track-number order. No tracks, no Play.
  tracks?: { musicTrackId?: string, trackNumber?: number }[],
  // `medium` (default) for a grid or shelf, `small` for a cover drawn under about 160px.
  coverSize?: 'small' | 'medium',
  // A cover URL that takes the place of fetching one, for stories and tests.
  art?: string | null,
  className?: string,
  'data-testid'?: string,
}

const sizes: Record<'small' | 'medium', ReleaseCoverSize> = { small: 'small_nocrop', medium: 'medium_nocrop' }

const overButton = (shown: boolean) => [
  'grid size-[2.75rem] place-items-center rounded-circle bg-ground/90 text-(length:--cb-type-heading-font-size) hover:bg-ground',
  'transition-opacity duration-fast ease-standard motion-reduce:transition-none',
  shown ? 'opacity-100' : 'opacity-0 group-hover/card:opacity-100 group-focus-within/card:opacity-100 pointer-coarse:opacity-100',
].join(' ')

/*
  A release as a square cover with its title, artist and year under it. The cover and title open
  the release; the artist opens the artist. Hovering or focusing the card brings up Play, which
  plays the whole release; while it plays the button stays, with the accent's level bars.
*/
const ReleaseCardView = ({
  releaseId, coverId, hasArtwork = true, title, to, artistName, artistTo, year, tracks, coverSize = 'medium', art,
  className, 'data-testid': testId = 'release-card',
}: ReleaseCardProps) => {
  const t = useStrings(strings)
  const [fetched, { coverIsLoading }] = useReleaseCover(art === undefined && hasArtwork && coverId ? coverId : null, sizes[coverSize])
  const src = art === undefined ? fetched : art
  const [failed, setFailed] = useState<string | null>(null)
  const [loaded, setLoaded] = useState<string | null>(null)
  const ids = useMemo(() => releaseCardPlayIds(tracks ?? []), [tracks])
  const playback = useTrackPlayback({ ids, idToPlay: ids[0], scope: 'release' })
  const name = title || t('music-kit.untitled')
  const current = playback.status !== 'idle'
  const showArt = !!src && failed !== src

  const face = (
    <span data-slot="release-card-face" className={`@container relative block aspect-media-square overflow-hidden bg-surface-hover ${cardFocus}`}>
      {!showArt && !(coverIsLoading && art === undefined && hasArtwork && coverId) && (
        <span className="absolute inset-0 grid place-items-center text-[28cqi] text-text-soft/60">
          <Icon icon={VinylRecordIcon} />
        </span>
      )}
      {showArt && (
        <img
          src={src}
          alt=""
          loading="lazy"
          decoding="async"
          draggable={false}
          onLoad={() => setLoaded(src)}
          onError={() => setFailed(src)}
          className={`absolute inset-0 size-full object-cover transition-opacity duration-slow ease-standard motion-reduce:transition-none ${loaded === src ? 'opacity-100' : 'opacity-0'}`}
        />
      )}
    </span>
  )

  const caption = (
    <span title={name} className="mt-2xs block truncate type-body text-text">{name}</span>
  )

  return (
    <div
      data-slot="release-card"
      data-testid={testId}
      data-release-id={releaseId}
      data-status={playback.status}
      className={`group/card relative flex min-w-0 flex-col ${className ?? ''}`}
    >
      {to !== undefined
        ? <Link to={to} className="group flex min-w-0 flex-col text-inherit no-underline outline-none">{face}{caption}</Link>
        : <div className="flex min-w-0 flex-col">{face}{caption}</div>}
      {(artistName || year) && (
        <span className="flex min-w-0 items-baseline gap-2xs type-body-s text-text-soft">
          {artistName && (
            <span title={artistName} className="min-w-0 truncate">
              {artistTo
                ? <Link to={artistTo} className={`text-inherit no-underline hover:text-text hover:underline ${focusRing}`}>{artistName}</Link>
                : artistName}
            </span>
          )}
          {year && <span className="shrink-0 tabular-nums">{year}</span>}
        </span>
      )}
      {ids.length > 0 && (
        <span className="pointer-events-none absolute inset-x-0 top-0 aspect-media-square">
          <span className={`pointer-events-auto absolute bottom-xs start-xs ${overButton(current)}`}>
            <PlayToggle
              playback={playback}
              title={name}
              reveal="group-hover/card:opacity-100 group-has-[button:focus-visible]/card:opacity-100"
              conceal="group-hover/card:opacity-0 group-has-[button:focus-visible]/card:opacity-0"
              className="size-full rounded-circle"
              data-testid="release-card-play"
            />
          </span>
        </span>
      )}
    </div>
  )
}

export const ReleaseCard = memo(ReleaseCardView)

export type ReleaseCardSkeletonProps = {
  // The lines under the cover: title and artist (default), `title` alone, or none (`false`), as the cards that replace it will have.
  captions?: boolean | 'title',
  className?: string,
}

// A card's place while its grid or shelf loads, in the same line boxes as a card, so nothing moves when it comes.
export const ReleaseCardSkeleton = ({ captions = true, className }: ReleaseCardSkeletonProps) => (
  <span data-slot="release-card-skeleton" aria-hidden="true" className={`flex min-w-0 flex-col ${className ?? ''}`}>
    <Skeleton className="block aspect-media-square w-full" />
    {captions && (
      <span className="mt-2xs block type-body"><Skeleton className="inline-block h-[0.75em] w-3/4 align-middle" /></span>
    )}
    {captions === true && (
      <span className="block type-body-s"><Skeleton className="inline-block h-[0.75em] w-1/2 align-middle" /></span>
    )}
  </span>
)

export type ReleaseGhostProps = {
  // Replaces the line where a title would be.
  title?: string,
  className?: string,
}

// A release that isn't there, as an empty shelf's stand-in: an empty cover and a line, inert.
export const ReleaseGhost = ({ title, className }: ReleaseGhostProps) => {
  const t = useStrings(strings)

  return (
    <div data-slot="release-ghost" data-testid="release-ghost" className={`flex min-w-0 flex-col ${className ?? ''}`}>
      <span aria-hidden="true" className="@container relative block aspect-media-square bg-surface-hover">
        <span className="absolute inset-0 grid place-items-center text-[28cqi] text-text-soft/40">
          <Icon icon={VinylRecordIcon} />
        </span>
      </span>
      <span className="mt-2xs truncate type-body text-text-soft">{title ?? t('music-kit.ghost.release')}</span>
    </div>
  )
}
