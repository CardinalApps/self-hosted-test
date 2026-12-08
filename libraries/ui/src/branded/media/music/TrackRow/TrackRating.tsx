import { useRef, useState } from 'react'
import type { MouseEvent } from 'react'
import { Icon } from '@cardinalapps/branding/icon'

import { useStrings } from '../../../../hooks/useStrings'
import { ratingForStars, ratingStars, starFill, useTrackRating } from '../../../../components/interaction/MusicTrack/useTrackRating'
import { OptionsSheet } from '../../../forms/OptionsSheet'
import { focusRing } from '../../../shell/Layout'
import { StarFillIcon, StarIcon } from '../glyphs'

import strings from '../i18n'

export type TrackRatingProps = {
  trackId: string,
  title: string,
  rating?: number | null,
  className?: string,
  /*
    In a track row: while nothing is rated the control waits for the row to be hovered or focused
    (a tap on the row focuses it), and on a phone it takes no room until then, so the title has it.
  */
  inRow?: boolean,
  // Keeps the control's room in the row but shows nothing, for a track that can't be played.
  disabled?: boolean,
}

const waitForRow = (display: 'grid' | 'inline-flex') => [
  'opacity-0 group-hover/row:opacity-100 group-focus-within/row:opacity-100',
  display === 'grid'
    ? 'max-md:hidden max-md:group-hover/row:grid max-md:group-focus-within/row:grid'
    : 'max-md:hidden max-md:group-hover/row:inline-flex max-md:group-focus-within/row:inline-flex',
].join(' ')

const HalfStar = ({ fill }: { fill: 'full' | 'half' | 'empty' }) => (
  <span className="relative inline-grid size-[1em] place-items-center">
    <Icon icon={StarIcon} className="col-start-1 row-start-1" />
    {fill !== 'empty' && (
      <span className={`col-start-1 row-start-1 inline-grid overflow-hidden ${fill === 'half' ? 'w-1/2 justify-self-start' : ''}`}>
        <Icon icon={StarFillIcon} className="size-[1em]" />
      </span>
    )}
  </span>
)

/*
  A track's rating. With one star (the default) it is a favourite toggle. With more, a pointer
  picks stars straight on the row, previewing as it moves; a keyboard or a touch opens a short list
  of ratings instead. Pressing the rating already held clears it.
*/
export const TrackRating = ({ trackId, title, rating: given, className, inRow, disabled }: TrackRatingProps) => {
  const t = useStrings(strings)
  const { rating, change, maxRating, halfRatings } = useTrackRating(trackId, given)
  const [preview, setPreview] = useState<number | null>(null)
  const [open, setOpen] = useState(false)
  const button = useRef<HTMLButtonElement>(null)
  const shown = ratingStars(rating, maxRating)
  const rated = rating !== null

  if (disabled) {
    return <span aria-hidden="true" className={`invisible max-md:hidden ${maxRating <= 1 ? 'w-[2rem]' : 'w-[2rem] pointer-fine:md:w-[7.5rem]'} ${className ?? ''}`} />
  }

  if (maxRating <= 1) {
    const favorite = rating === 1
    return (
      <button
        type="button"
        aria-pressed={favorite}
        aria-label={t('music-kit.rating.favorite', { title })}
        data-testid="track-rating"
        data-rating={rating ?? undefined}
        onClick={() => change(ratingForStars(1, rating, 1))}
        className={`grid size-[2rem] cursor-pointer place-items-center border-0 bg-transparent p-0 text-text-soft hover:text-text ${focusRing} ${rated ? 'text-text' : (inRow ? waitForRow('grid') : '')} ${className ?? ''}`}
      >
        <HalfStar fill={starFill(shown, 1)} />
      </button>
    )
  }

  const step = halfRatings ? 0.5 : 1
  const steps = Array.from({ length: maxRating / step }, (_, i) => (i + 1) * step)

  const starAt = (event: MouseEvent<HTMLSpanElement>, star: number) => {
    if (!halfRatings) {
      return star
    }
    const box = event.currentTarget.getBoundingClientRect()
    const rtl = getComputedStyle(event.currentTarget).direction === 'rtl'
    const left = event.clientX - box.left < box.width / 2
    return (rtl ? !left : left) ? star - 0.5 : star
  }

  const display = preview ?? shown

  return (
    <span data-testid="track-rating" data-rating={rating ?? undefined} className={`inline-flex items-center justify-end pointer-fine:md:w-[7.5rem] ${rated || !inRow ? '' : waitForRow('inline-flex')} ${className ?? ''}`}>
      <span
        aria-hidden="true"
        data-slot="rating-stars"
        onPointerLeave={() => setPreview(null)}
        className="hidden items-center text-text-soft pointer-fine:md:flex"
      >
        {Array.from({ length: maxRating }, (_, i) => i + 1).map((star) => (
          <span
            key={star}
            onPointerMove={(event) => setPreview(starAt(event, star))}
            onClick={(event) => change(ratingForStars(starAt(event, star), rating, maxRating))}
            className={`grid size-[1.5rem] cursor-pointer place-items-center ${display >= star - 0.5 ? 'text-text' : ''}`}
          >
            <HalfStar fill={starFill(display, star)} />
          </span>
        ))}
      </span>
      <button
        ref={button}
        type="button"
        aria-haspopup="dialog"
        aria-label={t('music-kit.rating.rate', { title })}
        onClick={() => setOpen(true)}
        className={[
          'inline-flex h-[2rem] cursor-pointer items-center gap-2xs border-0 bg-transparent px-2xs type-body-s tabular-nums text-text-soft hover:text-text',
          'pointer-fine:md:sr-only pointer-fine:md:focus-visible:not-sr-only',
          focusRing,
        ].join(' ')}
      >
        <HalfStar fill={rated ? 'full' : 'empty'} />
        {rated && <span>{shown}</span>}
      </button>
      {open && (
      <OptionsSheet
        id="rating"
        open={open}
        anchor={button.current}
        title={t('music-kit.rating.label')}
        selectedId={rated ? String(shown) : 'none'}
        options={[
          { id: 'none', label: t('music-kit.rating.clear') },
          ...steps.map((stars) => ({ id: String(stars), label: t('music-kit.rating.stars', { stars, max: maxRating }) })),
        ]}
        onPick={(id) => {
          if (id === 'none') {
            if (rated) {
              change(null)
            }
          } else {
            change(ratingForStars(Number(id), rating, maxRating))
          }
        }}
        onClose={() => setOpen(false)}
      />
      )}
    </span>
  )
}
