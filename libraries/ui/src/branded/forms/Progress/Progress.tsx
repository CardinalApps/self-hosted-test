import { Progress as ProgressPrimitive } from '@base-ui/react/progress'
import { useRef } from 'react'

import { cn, fill } from '../recipes'
import { useLoop } from './loop'

export type ProgressProps = {
  /** What is progressing, in sentence case: "Watched", "Scanning the library". */
  label: string,
  /** How far along, from `min` to `max`. Null when there is no measure yet: it then runs on its own. */
  value: number | null,
  min?: number,
  max?: number,
  /** A bar across its container, or a ring one em square that takes its size from the text around it. */
  shape?: 'bar' | 'ring',
  /** `media` sets the track on the scrim, for a bar drawn over artwork: a poster's resume bar. */
  surface?: 'ground' | 'media',
  /** What a screen reader says for the value: "40 minutes left". */
  valueText?: (value: number | null) => string,
  className?: string,
  'data-testid'?: string,
}

// The bar's segment is two fifths of the track and rests in its middle; 175% of its own width takes
// it clear of either end. The ring's arc turns once a second, as the brand's spinner does.
const sweep = [{ translate: '-175% 0' }, { translate: '175% 0' }]
const turn = [{ rotate: '0turn' }, { rotate: '1turn' }]
const period = { bar: 1600, ring: 1000 }

const track = {
  ground: 'bg-glass-strong border-solid border-(length:--cb-rule-row) border-rule haus:box-content',
  media: 'bg-scrim',
}

/**
 * How far something has got: a bar for a resume point or a scan, a ring where there is room only for
 * a glyph. The part done is in the accent on a quiet track, and in ink in Haus, where red is kept
 * for what plays. With no value it runs on its own, a
 * segment sweeping the bar or an arc turning on the ring, and under reduced motion it holds still.
 */
export const Progress = ({
  label,
  value,
  min = 0,
  max = 100,
  shape = 'bar',
  surface = 'ground',
  valueText,
  className,
  'data-testid': testId,
}: ProgressProps) => {
  const moving = useRef<HTMLElement & SVGSVGElement>(null)
  const indeterminate = value === null
  useLoop(moving, shape === 'bar' ? sweep : turn, period[shape], indeterminate)

  const root = {
    'data-slot': 'progress',
    'data-shape': shape,
    'data-testid': testId,
    'aria-label': label,
    value,
    min,
    max,
    getAriaValueText: valueText && ((_formatted: string, current: number | null) => valueText(current)),
  }

  if (shape === 'ring') {
    const done = indeterminate ? 25 : Math.min(100, Math.max(0, ((value - min) / (max - min)) * 100))

    // A span, so a ring can sit inside a line of text.
    return (
      <ProgressPrimitive.Root {...root} render={<span />} className={cn('inline-flex size-[1em] shrink-0 align-[-0.125em]', className)}>
        <svg ref={moving} viewBox="0 0 16 16" fill="none" strokeWidth="2" className="size-full -rotate-90" aria-hidden="true" focusable="false">
          <circle cx="8" cy="8" r="7" className={surface === 'media' ? 'stroke-scrim' : 'stroke-glass-strong haus:stroke-rule haus:opacity-25'} />
          <circle
            data-slot="progress-indicator"
            cx="8"
            cy="8"
            r="7"
            pathLength="100"
            strokeDasharray="100"
            strokeDashoffset={100 - done}
            className="stroke-primary haus:stroke-text [transition-property:stroke-dashoffset] duration-base ease-standard"
          />
        </svg>
      </ProgressPrimitive.Root>
    )
  }

  return (
    <ProgressPrimitive.Root {...root} className={cn('w-full', className)}>
      <ProgressPrimitive.Track
        data-slot="progress-track"
        className={cn('relative flex h-2xs w-full justify-center overflow-hidden rounded-progress', track[surface])}
      >
        {indeterminate ? (
          <span ref={moving} data-slot="progress-indicator" className={cn('h-full w-2/5 rounded-progress', fill, 'haus:bg-text')} />
        ) : (
          <ProgressPrimitive.Indicator
            data-slot="progress-indicator"
            className={cn('absolute inset-y-0 [transition-property:width] duration-base ease-standard', fill, 'haus:bg-text')}
          />
        )}
      </ProgressPrimitive.Track>
    </ProgressPrimitive.Root>
  )
}
