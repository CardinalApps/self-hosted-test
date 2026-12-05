import { Slider as SliderPrimitive } from '@base-ui/react/slider'
import { useLayoutEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'

import { cn, fill, ringWithin, squareOrRound } from '../recipes'

export type SliderProps = {
  /** What the value is, in sentence case: "Volume", "Seek". It names the thumb for a screen reader. */
  label: string,
  value?: number,
  defaultValue?: number,
  min?: number,
  max?: number,
  step?: number,
  /** The step for Page Up and Page Down, and Shift with an arrow. */
  largeStep?: number,
  /** Fires on every move: a drag, a press on the track, a key. */
  onValueChange?: (value: number) => void,
  /** Fires once the move ends: the drag lets go, or the key is pressed. */
  onValueCommitted?: (value: number) => void,
  /** How far a second, quieter track runs, in the slider's units: what a video has buffered. */
  buffered?: number,
  /** What a screen reader says for a value: "12 minutes of 1 hour 30". */
  valueText?: (value: number) => string,
  /**
   * What to show above the pointer while it is over the slider, for the value under it: the time a
   * scrubber would seek to, or a thumbnail of that frame. Not shown to a screen reader, which hears
   * `valueText` for the value the keys reach.
   */
  preview?: (value: number) => ReactNode,
  /** The value under the pointer while it is over the slider, and null once it leaves: for a caller that shows it in place of a `preview`. */
  onHover?: (value: number | null) => void,
  disabled?: boolean,
  /**
   * `thin`: a hairline track in a mid shade of the text (3:1 on the grounds), for a slider that sits in a bar and
   * mustn't shout, such as a music player's: its thumb shows only while the pointer is over it,
   * it is dragged or it has focus.
   */
  variant?: 'default' | 'thin',
  /** `ink`: the part reached in the text's colour, for a setting such as volume, where red would say "playing". */
  tone?: 'accent' | 'ink',
  className?: string,
  'data-testid'?: string,
}

const clamp = (ratio: number) => Math.min(1, Math.max(0, ratio))

/**
 * One value along a track, for volume and for a video's scrubber: the arrow keys step it, Page Up
 * and Page Down take large steps, Home and End go to the ends, and a press on the track moves the
 * thumb there. The part reached is in the accent; `buffered` draws a quieter second track under it,
 * and `preview` shows what lies under the pointer before it is pressed. The thumb is square in Haus
 * and round in Theater, in the text's colour so it stands off any ground.
 */
export const Slider = ({
  label,
  min = 0,
  max = 100,
  buffered,
  valueText,
  preview,
  onHover,
  onValueChange,
  onValueCommitted,
  variant = 'default',
  tone = 'accent',
  className,
  'data-testid': testId,
  ...props
}: SliderProps) => {
  const control = useRef<HTMLDivElement>(null)
  const track = useRef<HTMLDivElement>(null)
  const [hovered, setHovered] = useState<number | null>(null)

  // Lengths set on the track as custom properties, since the brand draws without inline styles.
  useLayoutEffect(() => {
    const node = track.current
    if (!node) return
    if (buffered === undefined) node.style.removeProperty('--slider-buffered')
    else node.style.setProperty('--slider-buffered', `${clamp((buffered - min) / (max - min)) * 100}%`)
  }, [buffered, min, max])

  const hover = (event: PointerEvent<HTMLDivElement>) => {
    const node = control.current
    if ((!preview && !onHover) || !node || props.disabled || event.pointerType === 'touch') return
    const rect = node.getBoundingClientRect()
    const ratio = rect.width > 0 ? clamp((event.clientX - rect.left) / rect.width) : 0
    const value = min + ratio * (max - min)
    node.style.setProperty('--slider-hover', `${ratio * 100}%`)
    setHovered(value)
    onHover?.(value)
  }

  const leave = () => {
    setHovered(null)
    onHover?.(null)
  }

  return (
    <SliderPrimitive.Root
      data-slot="slider"
      data-testid={testId}
      min={min}
      max={max}
      thumbAlignment="edge"
      onValueChange={onValueChange && ((value) => onValueChange(value as number))}
      onValueCommitted={onValueCommitted && ((value) => onValueCommitted(value as number))}
      className={cn('group/slider w-full touch-none select-none', className)}
      {...props}
    >
      <SliderPrimitive.Control
        ref={control}
        data-slot="slider-control"
        onPointerMove={hover}
        onPointerLeave={leave}
        className={cn(
          'relative flex h-[1.5rem] w-full cursor-pointer items-center data-disabled:cursor-not-allowed',
          // A fingertip's 44px reach, most of it beyond the box, so the layout and the track hardly grow.
          'pointer-coarse:h-[2rem] pointer-coarse:before:absolute pointer-coarse:before:inset-x-0 pointer-coarse:before:-inset-y-[0.375rem]',
        )}
      >
        <SliderPrimitive.Track
          ref={track}
          data-slot="slider-track"
          className={cn(
            'relative w-full overflow-hidden rounded-progress',
            variant === 'thin'
              ? 'h-[0.25rem] bg-text/50'
              : [
                  'h-2xs bg-glass-strong border-solid border-(length:--cb-rule-row) border-rule',
                  // Haus's ink rule is as thick as Theater's hairline is thin: outside the track, it leaves the fill its full height.
                  'haus:box-content',
                ],
          )}
        >
          {buffered !== undefined && (
            <div data-slot="slider-buffered" aria-hidden="true" className={cn('absolute inset-y-0 left-0 w-(--slider-buffered)', variant === 'thin' ? 'bg-text/75' : 'bg-disabled')} />
          )}
          <SliderPrimitive.Indicator data-slot="slider-indicator" className={cn(tone === 'ink' ? 'bg-text' : fill, 'data-disabled:bg-none data-disabled:bg-disabled')} />
        </SliderPrimitive.Track>
        <SliderPrimitive.Thumb
          data-slot="slider-thumb"
          getAriaLabel={() => label}
          getAriaValueText={valueText && ((_formatted, value) => valueText(value))}
          className={cn(
            variant === 'thin'
              ? 'size-xs opacity-0 group-hover/slider:opacity-100 group-data-dragging/slider:opacity-100 has-[:focus-visible]:opacity-100'
              : 'size-s',
            'bg-text',
            squareOrRound,
            '[transition-property:var(--cb-motion-properties)] duration-fast ease-standard',
            ringWithin,
            'data-disabled:bg-disabled',
          )}
        />
        {preview && hovered !== null && (
          <div
            data-slot="slider-preview"
            aria-hidden="true"
            className={cn(
              'pointer-events-none absolute bottom-full left-(--slider-hover) mb-2xs -translate-x-1/2',
              'bg-surface-raised px-xs py-2xs text-text type-body-s whitespace-nowrap shadow-raised-s',
              'rounded-card border-solid border-(length:--cb-rule-row) border-rule',
            )}
          >
            {preview(hovered)}
          </div>
        )}
      </SliderPrimitive.Control>
    </SliderPrimitive.Root>
  )
}
