import type { ReactNode } from 'react'
import { Icon, PauseIcon, PlayIcon } from '@cardinalapps/branding/icon'
import { Spinner } from '@cardinalapps/branding/spinner'

import { useStrings } from '../../../hooks/useStrings'
import type { TrackPlayback } from '../../../components/interaction/MusicTrack/useTrackPlayback'
import { focusRing } from '../../shell/Layout'
import { useReducedMotion } from './motion'

import strings from './i18n'

const BARS = [
  { x: 1, rest: 7, values: '7;13;5;11;7' },
  { x: 6.5, rest: 12, values: '12;5;14;7;12' },
  { x: 12, rest: 9, values: '9;14;6;12;9' },
]

/*
  Three level bars: moving while the track plays, still while it's paused. They take the text's
  colour, so the caller decides whether they're the accent. Reduced motion keeps them still.
*/
export const LevelBars = ({ moving, className }: { moving: boolean, className?: string }) => {
  const still = useReducedMotion()
  const animate = moving && !still

  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" fill="currentColor" className={`size-[1em] ${className ?? ''}`} data-slot="level-bars" data-moving={animate || undefined}>
      {BARS.map(({ x, rest, values }) => (
        <rect key={x} x={x} y={16 - rest} width={3} height={rest}>
          {animate && (
            <>
              <animate attributeName="height" values={values} dur="1.1s" repeatCount="indefinite" />
              <animate attributeName="y" values={values.split(';').map((v) => 16 - Number(v)).join(';')} dur="1.1s" repeatCount="indefinite" />
            </>
          )}
        </rect>
      ))}
    </svg>
  )
}

export type PlayToggleProps = {
  playback: TrackPlayback,
  // What is played, for the button's name: a track's or a release's title.
  title: string,
  disabled?: boolean,
  // What shows at rest while nothing of this plays: a track number, or nothing over art.
  rest?: ReactNode,
  // The caller's hover and focus, as classes: shows the button's Play or Pause in place of the rest.
  reveal: string,
  // The opposite of `reveal`, for the rest and the level bars.
  conceal: string,
  className?: string,
  'data-testid'?: string,
}

/*
  The play and pause of a track row or a release cover. At rest it shows `rest`, or level bars
  while this plays (accent) or is paused (soft); on hover or focus, Play or Pause. Loading shows a
  spinner throughout.
*/
export const PlayToggle = ({ playback, title, disabled, rest, reveal, conceal, className, 'data-testid': testId }: PlayToggleProps) => {
  const t = useStrings(strings)
  const { status } = playback
  const current = status === 'playing' || status === 'paused'

  let label = t('music-kit.play', { title })
  if (status === 'playing') {
    label = t('music-kit.pause', { title })
  } else if (status === 'loading') {
    label = t('music-kit.loading', { title })
  }

  const layer = 'absolute inset-0 grid place-items-center transition-opacity duration-fast ease-standard motion-reduce:transition-none'

  return (
    <button
      type="button"
      onClick={playback.toggle}
      disabled={disabled || status === 'loading'}
      aria-label={label}
      data-status={status}
      data-testid={testId}
      className={`relative cursor-pointer border-0 bg-transparent p-0 text-text disabled:cursor-default ${focusRing} ${className ?? ''}`}
    >
      {status === 'loading' && (
        <span className={layer}><Spinner label={null} className="size-[1em]" /></span>
      )}
      {status !== 'loading' && (
        <>
          <span aria-hidden="true" className={`${layer} ${disabled ? '' : conceal}`}>
            {current ? <LevelBars moving={status === 'playing'} className={status === 'playing' ? 'text-primary' : 'text-text-soft'} /> : rest}
          </span>
          {!disabled && (
            <span aria-hidden="true" className={`${layer} opacity-0 ${reveal}`}>
              <Icon icon={status === 'playing' ? PauseIcon : PlayIcon} />
            </span>
          )}
        </>
      )}
    </button>
  )
}
