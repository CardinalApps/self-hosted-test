import { useCallback, useState } from 'react'
import type { ReactNode } from 'react'
import { Text } from '@cardinalapps/branding/text'
import { TitleCard } from '@cardinalapps/ui/media/PosterCard'
import { useOptionsSheet } from '@cardinalapps/ui/forms/OptionsSheet'
import type { Anchor } from '@cardinalapps/ui/forms/OptionsSheet'
import { gutter } from '@cardinalapps/ui/shell/Layout'
import { enter, staggerRows } from '@cardinalapps/ui/shell/Motion'
import { useStrings } from '@cardinalapps/ui/src/hooks/useStrings'
import type { CinemaVersion } from '@cardinalapps/ui/src/store/types/cinema'

import { duration, joinFacts, timecode } from './format'
import strings from './i18n'
import type { ResumePoint } from './versions'
import { unplayable } from './versions'

type Frame = 'poster' | 'still'

/*
  The poster, or an episode's still, at the start of a title page: the art, or a Title Card in the
  title's colours when there's none or it fails.
*/
export const ArtFrame = ({ art, frame, title, paletteKey }: { art?: string | null, frame: Frame, title: string, paletteKey?: string }) => {
  const [failed, setFailed] = useState<string | null>(null)
  const hasArt = Boolean(art) && failed !== art
  const shape = frame === 'poster' ? 'portrait' : 'landscape'

  return (
    <div
      data-slot="art-frame"
      className={`@container relative overflow-hidden rounded-card bg-ground-low shadow-raised-l ${frame === 'poster' ? 'aspect-media-poster' : 'aspect-media-wide'}`}
    >
      {hasArt && art
        ? <img src={art} alt="" decoding="async" onError={() => setFailed(art)} className="absolute inset-0 size-full object-cover" />
        : <TitleCard title={title} shape={shape} paletteKey={paletteKey} size="large" />}
      <span aria-hidden="true" className="pointer-events-none absolute inset-0 rounded-card border-solid border-(length:--cb-rule-row) border-rule" />
    </div>
  )
}

const columns: Record<Frame, string> = {
  poster: 'md:grid-cols-[11rem_minmax(0,1fr)] lg:grid-cols-[13rem_minmax(0,1fr)] 2xl:grid-cols-[15rem_minmax(0,1fr)]',
  still: 'md:grid-cols-[16rem_minmax(0,1fr)] lg:grid-cols-[22rem_minmax(0,1fr)] 2xl:grid-cols-[26rem_minmax(0,1fr)]',
}

/*
  A title page's head: the art frame at the start and the words beside it; on a phone, the art over
  the words.
*/
export const DetailHead = ({ frame, art, children }: { frame: Frame, art: ReactNode, children: ReactNode }) => (
  <div className={`grid items-start gap-m md:gap-l ${columns[frame]}`}>
    <div className={`${frame === 'poster' ? 'w-[45%] md:w-auto' : ''} ${enter}`}>{art}</div>
    <div className={`flex min-w-0 flex-col ${enter} [--enter-col:0.5]`}>{children}</div>
  </div>
)

// A title page's column: the head, then its rows. The backdrop comes first, then the art, the words and the rows below.
export const detailPage = `flex flex-col gap-xl pb-l ${gutter} ${staggerRows}`

export const Eyebrow = ({ children }: { children?: string }) => (
  children ? <p className="m-0 mb-2xs font-text type-body-s font-bold tracking-[0.08em] uppercase text-text-soft">{children}</p> : null
)

export const Title = ({ children, ...rest }: { children: string, 'data-testid'?: string }) => (
  <Text step="display-l" level={1} {...rest} className="m-0 line-clamp-2 text-text text-balance max-md:text-(length:--cb-type-display-m-font-size)">
    {children}
  </Text>
)

export const Facts = ({ children, ...rest }: { children: string, 'data-testid'?: string }) => (
  children ? <p {...rest} className="m-0 mt-xs font-text type-body font-medium text-text-soft">{children}</p> : null
)

export const Tagline = ({ children }: { children?: string }) => (
  children ? <p className="m-0 mt-m line-clamp-2 max-w-[60ch] font-display text-(length:--cb-type-title-font-size) leading-[1.2] text-text-body">{children}</p> : null
)

export const Body = ({ children, lines, gap = 'mt-s' }: { children?: string, lines: 3 | 4 | 5, gap?: string }) => {
  const clamp = { 3: 'line-clamp-3', 4: 'line-clamp-4', 5: 'line-clamp-5' }[lines]

  return children ? <p className={`m-0 ${gap} ${clamp} max-w-[75ch] font-text type-body text-text-body`}>{children}</p> : null
}

export const Actions = ({ children }: { children: ReactNode }) => (
  <div className="mt-m flex flex-wrap items-center gap-xs">{children}</div>
)

// The playability line: reserved even when empty, so the page doesn't move when a version changes.
export const Warning = ({ children, ...rest }: { children?: string, 'data-testid'?: string }) => (
  <p {...rest} className="m-0 mt-s min-h-[1.5em] font-text type-body font-semibold text-label">{children}</p>
)

export const useDetailWords = () => {
  const t = useStrings(strings)

  const versionName = useCallback((version: CinemaVersion) => (
    [version.edition, version.versionLabel].filter(Boolean).join(' · ') || t('detail.version.original')
  ), [t])

  const partsLabel = useCallback((version?: CinemaVersion | null) => {
    const count = version?.parts.length ?? 0

    return count > 1 ? t('detail.parts', { count }) : null
  }, [t])

  const resumeLabel = useCallback((point: ResumePoint) => (
    point.parts > 1
      ? t('detail.resume-part', { part: point.part + 1, time: timecode(point.seconds) })
      : t('detail.resume', { time: timecode(point.seconds) })
  ), [t])

  return { t, versionName, partsLabel, resumeLabel }
}

/*
  "Versions": the title's files, by edition and label, with how long each runs, how many parts it
  has, and whether this browser can play it.
*/
export const useVersionsSheet = () => {
  const open = useOptionsSheet()
  const { t, versionName, partsLabel } = useDetailWords()

  return useCallback((versions: CinemaVersion[], selected: number, onPick: (index: number) => void, anchor: Anchor) => {
    open({
      id: 'versions',
      title: t('detail.versions'),
      selectedId: versions[selected]?.key,
      options: versions.map((version) => ({
        id: version.key,
        label: versionName(version),
        detail: joinFacts([duration(version.durationSeconds), partsLabel(version), unplayable(version) && t('detail.unplayable.short')]) || undefined,
      })),
    }, (key) => onPick(Math.max(0, versions.findIndex((version) => version.key === key))), anchor)
  }, [open, t, versionName, partsLabel])
}
