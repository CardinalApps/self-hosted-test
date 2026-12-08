import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from '@cardinalapps/branding/icon'
import { Skeleton } from '@cardinalapps/branding/skeleton'
import { Beads, BeadsSkeleton, PlayToggle, TrackRow } from '@cardinalapps/ui/media/music'
import { focusRing } from '@cardinalapps/ui/shell/Layout'
import { VinylRecordIcon } from '@cardinalapps/ui/shell/Glyphs'
import useAppUrl from '@cardinalapps/ui/src/hooks/useAppUrl'
import { useReleaseCover } from '@cardinalapps/ui/src/hooks/useReleaseCover'
import { useStrings } from '@cardinalapps/ui/src/hooks/useStrings'
import { releaseCardPlayIds } from '@cardinalapps/ui/src/components/interaction/MusicRelease/releaseCard'
import { useTrackPlayback } from '@cardinalapps/ui/src/components/interaction/MusicTrack/useTrackPlayback'
import { isFavorite } from '@cardinalapps/ui/src/lib/media/ratings'

import { timelineFacts, timelineGap } from '../../../pages/Artist/artistMeta'
import type { DiscographyEntry } from '../../../pages/Artist/discography'

import strings from './i18n'

const SKELETON_ROWS = 4

const row = 'grid grid-cols-[5rem_minmax(0,1fr)] gap-x-s gap-y-xs md:grid-cols-[3.5rem_8rem_minmax(0,1fr)] md:gap-x-m'

// A release's cover, linking to it, with Play for the whole release over its corner.
const Cover = ({ entry, to, className }: { entry: DiscographyEntry, to: string, className?: string }) => {
  const t = useStrings(strings)
  const [src] = useReleaseCover(entry.hasArtwork ? entry.id : null, 'medium_nocrop')
  const [failed, setFailed] = useState<string | null>(null)
  const ids = useMemo(() => releaseCardPlayIds(entry.tracks), [entry.tracks])
  const playback = useTrackPlayback({ ids, idToPlay: ids[0], scope: 'release' })
  const current = playback.status !== 'idle'
  const name = entry.title || t('artist.untitled')

  return (
    <span className={`group/cover relative block aspect-media-square self-start ${className ?? ''}`}>
      <Link to={to} tabIndex={-1} aria-hidden="true" className="absolute inset-0 block overflow-hidden bg-surface-hover">
        {src && failed !== src
          ? <img src={src} alt="" loading="lazy" decoding="async" draggable={false} onError={() => setFailed(src)} className="size-full object-cover" />
          : <span className="grid size-full place-items-center text-text-soft/60"><Icon icon={VinylRecordIcon} /></span>}
      </Link>
      {ids.length > 0 && (
        <span
          className={[
            'absolute bottom-2xs start-2xs grid size-[2.25rem] place-items-center rounded-circle bg-ground/90',
            'transition-opacity duration-fast ease-standard motion-reduce:transition-none',
            current ? 'opacity-100' : 'opacity-0 group-hover/cover:opacity-100 group-focus-within/cover:opacity-100 pointer-coarse:opacity-100',
          ].join(' ')}
        >
          <PlayToggle
            playback={playback}
            title={name}
            reveal="group-hover/cover:opacity-100 group-has-[button:focus-visible]/cover:opacity-100"
            conceal="group-hover/cover:opacity-0 group-has-[button:focus-visible]/cover:opacity-0"
            className="size-full rounded-circle"
            data-testid="timeline-release-play"
          />
        </span>
      )}
    </span>
  )
}

const Year = ({ year, className }: { year: number | null, className?: string }) => (
  year ? <span className={`type-body-s tabular-nums text-text-soft ${className ?? ''}`}>{year}</span> : null
)

type ArtistTimelineProps = {
  // Newest release first.
  discography: DiscographyEntry[],
  loading: boolean,
  tracksPending: boolean,
  // A release pointed at or focused here, for the disk map to pick out; null when none.
  onActive?: (musicReleaseId: string | null) => void,
}

/*
  The discography as a dated spine, newest first, release types mixed: each release's year, cover,
  title and figures, a bead per track sized by its plays, and its favourite tracks. A long silence
  between releases is marked with its length.
*/
export const ArtistTimeline = ({ discography, loading, tracksPending, onActive }: ArtistTimelineProps) => {
  const t = useStrings(strings)
  const appUrl = useAppUrl()

  if (loading && !discography.length) {
    return (
      <ol aria-hidden="true" className="m-0 flex list-none flex-col gap-l p-0">
        {Array.from({ length: SKELETON_ROWS }, (_, index) => (
          <li key={index} className={row}>
            <span className="hidden md:block"><Skeleton className="block h-[1em] w-[4ch] type-body-s" /></span>
            <Skeleton className="block aspect-media-square w-full" />
            <span className="flex flex-col gap-xs">
              <Skeleton className="block h-[1em] w-2/3 type-body" />
              <Skeleton className="block h-[1em] w-1/2 type-body-s" />
            </span>
          </li>
        ))}
      </ol>
    )
  }

  return (
    <ol data-testid="artist-timeline" className="m-0 flex list-none flex-col gap-l p-0">
      {discography.map((entry, index) => {
        const gap = timelineGap(discography, index)
        const to = appUrl('release', { params: { ':id': entry.musicReleaseId } })
        const title = entry.title || t('artist.untitled')
        const type = entry.releaseType ? t.dynamic(`music-artist.timeline.type.${entry.releaseType}`, entry.releaseType) : null
        const facts = [type, ...timelineFacts(entry, t)].filter(Boolean).join(' · ')
        const favorites = entry.tracks.filter((track) => isFavorite(track.rating))

        return (
          <li
            key={entry.musicReleaseId || entry.id}
            data-testid="timeline-release"
            data-release-id={entry.musicReleaseId}
            onPointerEnter={() => onActive?.(entry.musicReleaseId)}
            onPointerLeave={() => onActive?.(null)}
            onFocus={() => onActive?.(entry.musicReleaseId)}
            onBlur={() => onActive?.(null)}
            className="flex flex-col gap-l"
          >
            {!!gap && (
              <p data-testid="timeline-gap" className="m-0 flex flex-col items-start gap-2xs text-text-soft">
                <span aria-hidden="true" className="ms-s block h-m w-(--cb-rule-row) bg-rule" />
                <span className="whitespace-nowrap type-body-s tabular-nums">{t('music-artist.timeline.gap', { years: gap })}</span>
                <span aria-hidden="true" className="ms-s block h-m w-(--cb-rule-row) bg-rule" />
              </p>
            )}
            <div className={row}>
              <span className="hidden pt-2xs md:block"><Year year={entry.year} /></span>
              <Cover entry={entry} to={to} className="md:row-span-2" />
              <div className="flex min-w-0 flex-col gap-2xs">
                <Year year={entry.year} className="md:hidden" />
                <Link to={to} data-testid="timeline-release-link" className={`type-body text-text no-underline hover:underline ${focusRing}`}>
                  {title}
                </Link>
                <p className="m-0 type-body-s tabular-nums text-text-soft">{facts}</p>
                {!entry.tracks.length && tracksPending && !!entry.numTracks && (
                  <BeadsSkeleton count={entry.numTracks} className="mt-2xs" />
                )}
                {!!entry.tracks.length && (
                  <Beads
                    className="mt-2xs"
                    label={t('artist.timeline.beads', { title })}
                    beads={entry.tracks.map((track) => ({ id: track.musicTrackId, value: Number(track.playCount) || 0, label: track.title as string }))}
                  />
                )}
              </div>
              {!!favorites.length && (
                <div className="col-span-2 min-w-0 md:col-span-1 md:col-start-3" aria-label={t('artist.timeline.favorites', { title })} role="group">
                  {favorites.map((track, favoriteIndex) => (
                    <TrackRow
                      key={track.musicTrackId}
                      trackId={track.musicTrackId}
                      title={track.title as string}
                      number={Number(track.trackNumber) || undefined}
                      duration={Number(track.duration) || 0}
                      plays={Number(track.playCount) || 0}
                      rating={track.rating as number | null}
                      // Only this favourite and the ones after it, not the rest of the release.
                      queueIds={favorites.slice(favoriteIndex).map((later) => later.musicTrackId)}
                    />
                  ))}
                </div>
              )}
            </div>
          </li>
        )
      })}
    </ol>
  )
}
