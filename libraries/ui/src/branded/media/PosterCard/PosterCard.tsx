import { useState } from 'react'
import type { MouseEventHandler, ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Badge } from '@cardinalapps/branding/badge'
import { Icon, CheckIcon, DotsThreeIcon, PlayIcon } from '@cardinalapps/branding/icon'
import { Skeleton } from '@cardinalapps/branding/skeleton'

import { useStrings } from '../../../hooks/useStrings'
import { cardFocus, focusRing, shadeBottom } from '../../shell/Layout'
import { WatchProgress } from '../WatchProgress'

import { paletteIndexFor, titleSizeClass, TITLE_CARD_FACES } from './titleCard'
import type { PosterShape } from './titleCard'
import strings from './i18n'

export type PosterCardProps = {
  shape: PosterShape,
  title: string,
  // Under the title: a year, "S1, E3", "3 seasons".
  subtitle?: string,
  // The poster (portrait) or still/backdrop (landscape) URL. Without one, or when it fails, the card is a Title Card.
  art?: string | null,
  // From 0 to 1. Shown between the ends, unless the title is watched.
  progress?: number,
  watched?: boolean,
  // A short word in the top-left corner: "Up next".
  badge?: string,
  // Whose colours the Title Card wears; a show's episodes pass the show's title. The title by default.
  paletteKey?: string,
  // The title and subtitle under the card. Landscape cards have them by default, portrait cards don't.
  captions?: boolean,
  // What the card is, for tests and for restoring focus: `movie:<id>`, `episode:<id>`, `show:<id>`.
  cardKey?: string,
  // Where the card goes: a route in the app's router, or a plain URL. Or what it does, without either.
  to?: string,
  href?: string,
  onClick?: MouseEventHandler<HTMLElement>,
  // The TV's Play key on this card: a play button over the face.
  onPlay?: () => void,
  // The TV's Menu key on this card: an options button over the face. The event anchors a popout.
  onOptions?: MouseEventHandler<HTMLButtonElement>,
  className?: string,
}

const aspect: Record<PosterShape, string> = {
  portrait: 'aspect-media-poster',
  landscape: 'aspect-media-wide',
}

const checkSize: Record<PosterShape, string> = {
  portrait: 'size-[14cqi] text-[8cqi] top-[5cqi] right-[5cqi]',
  landscape: 'size-[8.5cqi] text-[5cqi] top-[3cqi] right-[3cqi]',
}

const cornerAt: Record<PosterShape, string> = {
  portrait: 'top-[5cqi] left-[5cqi]',
  landscape: 'top-[3cqi] left-[3cqi]',
}

const endAt: Record<PosterShape, string> = {
  portrait: 'top-[4cqi] right-[4cqi]',
  landscape: 'top-[2.5cqi] right-[2.5cqi]',
}

/*
  Play is in the middle of the face under a mouse, where it shows on hover. Under a finger it's
  always shown, so it keeps to the bottom corner, small, and the art stays clear.
*/
const playAt: Record<PosterShape, string> = {
  portrait: 'inset-0 m-auto size-[34cqi] text-[16cqi] pointer-coarse:inset-auto pointer-coarse:start-[5cqi] pointer-coarse:bottom-[5cqi] pointer-coarse:m-0 pointer-coarse:size-[17cqi] pointer-coarse:text-[9cqi]',
  landscape: 'inset-0 m-auto size-[22cqi] text-[10.5cqi] pointer-coarse:inset-auto pointer-coarse:start-[3cqi] pointer-coarse:bottom-[3cqi] pointer-coarse:m-0 pointer-coarse:size-[10cqi] pointer-coarse:text-[5.5cqi]',
}

const playOverProgress: Record<PosterShape, string> = {
  portrait: 'pointer-coarse:bottom-[13cqi]',
  landscape: 'pointer-coarse:bottom-[8cqi]',
}

const progressAt: Record<PosterShape, string> = {
  portrait: 'inset-x-[6.6cqi] bottom-[6.6cqi]',
  landscape: 'inset-x-[4cqi] bottom-[4cqi]',
}

export type TitleCardProps = {
  title: string,
  subtitle?: string,
  shape: PosterShape,
  paletteKey?: string,
  // `large` for a detail page's poster or still.
  size?: 'card' | 'large',
}

/*
  The face of a card without art: one of six warm gradients picked by the title, a soft light in the
  corner, and the title in the display face, sized so no word breaks. Fills its parent, which must
  be a size container (`@container`).
*/
export const TitleCard = ({ title, subtitle, shape, paletteKey, size = 'card' }: TitleCardProps) => (
  <span
    data-slot="title-card"
    className={`absolute inset-0 flex bg-linear-to-b ${TITLE_CARD_FACES[paletteIndexFor(paletteKey ?? title)]} ${shape === 'portrait' ? 'flex-col justify-end px-[9.2cqi] pb-[10cqi]' : 'items-center justify-center p-[7cqi] text-center'}`}
  >
    <span aria-hidden="true" className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,color-mix(in_oklab,var(--cb-color-glow)_16%,transparent),transparent_62%)]" />
    <span className={`relative font-display leading-[1.15] tracking-[-0.01em] text-text text-balance break-normal ${shape === 'portrait' ? 'line-clamp-4' : 'line-clamp-2'} ${titleSizeClass(title, shape, size)}`}>
      {title}
    </span>
    {shape === 'portrait' && subtitle && (
      <span className="relative mt-[4cqi] truncate text-[8.3cqi] font-medium text-text-soft">{subtitle}</span>
    )}
  </span>
)

// Sized with the card, but never under the 24px a pointer target needs.
const overButton = [
  'pointer-events-auto flex min-h-[1.5rem] min-w-[1.5rem] cursor-pointer items-center justify-center rounded-circle border-0 bg-ground-low/80 text-text backdrop-blur-sm',
  'opacity-0 transition-opacity duration-fast ease-standard group-hover/card:opacity-100 group-focus-within/card:opacity-100 focus-visible:opacity-100 pointer-coarse:opacity-100 motion-reduce:transition-none',
  'hover:bg-focus hover:text-ground',
  `${focusRing} focus-visible:bg-focus focus-visible:text-ground`,
].join(' ')

/*
  A movie, show or episode as the TV draws it: art or a Title Card, a hairline over it, the watch
  progress or a watched check, an optional badge, and a focus ring. Landscape cards carry their
  title and subtitle underneath. Where the TV has a Play or Menu key, the card has a play or options
  button over its face. The card fills its parent's width.
*/
export const PosterCard = ({
  shape, title, subtitle, art, progress, watched, badge, paletteKey, captions = shape === 'landscape',
  cardKey, to, href, onClick, onPlay, onOptions, className,
}: PosterCardProps) => {
  const t = useStrings(strings)
  const [failed, setFailed] = useState<string | null>(null)
  const [loaded, setLoaded] = useState<string | null>(null)
  const hasArt = Boolean(art) && failed !== art
  const showProgress = !watched && progress !== undefined && progress > 0 && progress < 1

  const face = (
    <span
      data-slot="poster-card-face"
      className={`@container relative block overflow-hidden rounded-card bg-ground-low ${aspect[shape]} ${cardFocus}`}
    >
      {!hasArt && <TitleCard title={title} subtitle={captions ? undefined : subtitle} shape={shape} paletteKey={paletteKey} />}
      {hasArt && art && (
        <img
          src={art}
          alt={captions ? '' : title}
          loading="lazy"
          decoding="async"
          draggable={false}
          onLoad={() => setLoaded(art)}
          onError={() => setFailed(art)}
          className={`absolute inset-0 size-full object-cover transition-[opacity,scale] duration-slow ease-standard motion-safe:group-hover/card:scale-103 motion-safe:group-focus-within/card:scale-103 motion-reduce:transition-none ${loaded === art ? 'opacity-100' : 'opacity-0'}`}
        />
      )}
      <span aria-hidden="true" className="pointer-events-none absolute inset-0 rounded-card border-solid border-(length:--cb-rule-row) border-rule" />
      {showProgress && (
        <>
          <span aria-hidden="true" className={`absolute inset-x-0 bottom-0 ${shape === 'landscape' ? 'h-[28%]' : 'h-[18%]'} ${shadeBottom}`} />
          <span className={`absolute ${progressAt[shape]}`}><WatchProgress value={progress} /></span>
        </>
      )}
      {watched && (
        <span
          data-slot="poster-card-watched"
          className={`absolute flex items-center justify-center rounded-circle bg-primary text-on-accent haus:bg-text haus:text-ground shadow-raised-s ${checkSize[shape]} ${onOptions ? 'group-hover/card:opacity-0 group-focus-within/card:opacity-0 pointer-coarse:opacity-0' : ''}`}
        >
          <Icon icon={CheckIcon} label={t('poster-card.watched')} />
        </span>
      )}
      {badge && <Badge className={`absolute border-transparent bg-primary text-on-accent haus:bg-text haus:text-ground ${cornerAt[shape]}`} data-testid="poster-card-badge">{badge}</Badge>}
    </span>
  )

  const body: ReactNode = (
    <>
      {face}
      {captions && (
        <span className="mt-2xs flex min-w-0 flex-col">
          {hasArt && <span className="truncate font-text type-body font-semibold text-text-body group-hover:text-text group-focus-visible:text-text">{title}</span>}
          {subtitle && <span className={`truncate ${hasArt ? 'type-body-s text-text-soft' : 'type-body-s font-medium text-text-body'}`}>{subtitle}</span>}
        </span>
      )}
      {!captions && subtitle && hasArt && <span className="sr-only">{subtitle}</span>}
    </>
  )

  const classes = `group relative flex w-full min-w-0 flex-col rounded-card text-start no-underline outline-none`
  const card = {
    className: classes,
    onClick,
  }

  let element: ReactNode
  if (to !== undefined) {
    element = <Link to={to} {...card}>{body}</Link>
  } else if (href !== undefined) {
    element = <a href={href} {...card}>{body}</a>
  } else if (onClick) {
    element = <button type="button" {...card} className={`${classes} w-full cursor-pointer border-0 bg-transparent p-0`}>{body}</button>
  } else {
    element = <div {...card}>{body}</div>
  }

  return (
    <div
      data-slot="poster-card"
      data-testid="poster-card"
      data-shape={shape}
      data-key={cardKey}
      data-watched={watched ? '' : undefined}
      data-progress={showProgress ? String(progress) : undefined}
      className={`group/card relative min-w-0 ${className ?? ''}`}
    >
      {element}
      {(onPlay || onOptions) && (
        <div className={`@container pointer-events-none absolute inset-x-0 top-0 ${aspect[shape]}`}>
          {onPlay && (
            <button
              type="button"
              onClick={onPlay}
              aria-label={t('poster-card.play', { title })}
              data-testid="poster-card-play"
              className={`absolute ${playAt[shape]} ${showProgress ? playOverProgress[shape] : ''} ${overButton}`}
            >
              <Icon icon={PlayIcon} />
            </button>
          )}
          {onOptions && (
            <button
              type="button"
              onClick={onOptions}
              aria-label={t('poster-card.options', { title })}
              data-testid="poster-card-options"
              className={`absolute ${endAt[shape]} ${checkSize[shape].split(' ').slice(0, 2).join(' ')} ${overButton}`}
            >
              <Icon icon={DotsThreeIcon} />
            </button>
          )}
        </div>
      )}
    </div>
  )
}

export type PosterCardSkeletonProps = {
  shape: PosterShape,
  captions?: boolean,
  className?: string,
}

// A card's place while its shelf or grid loads.
export const PosterCardSkeleton = ({ shape, captions = shape === 'landscape', className }: PosterCardSkeletonProps) => (
  <span data-slot="poster-card-skeleton" aria-hidden="true" className={`flex min-w-0 flex-col ${className ?? ''}`}>
    <Skeleton className={`block w-full rounded-card ${aspect[shape]}`} />
    {captions && (
      <span className="mt-2xs flex flex-col gap-2xs">
        <Skeleton className="block h-[1em] w-3/4 type-body" />
        <Skeleton className="block h-[1em] w-1/3 type-body-s" />
      </span>
    )}
  </span>
)
