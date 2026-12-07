import { useState } from 'react'
import type { ReactNode, Ref } from 'react'
import { Button } from '@cardinalapps/branding/button'
import { ArrowClockwiseIcon, ArrowLeftIcon, DotsThreeIcon, Icon, PauseIcon, PlayIcon } from '@cardinalapps/branding/icon'
import type { Glyph } from '@cardinalapps/branding/icon'

import { useStrings } from '../../../hooks/useStrings'
import { cn } from '../../forms/recipes'
import { Slider } from '../../forms/Slider'
import { CornersInIcon, CornersOutIcon, SkipBackIcon, SkipForwardIcon, SpeakerHighIcon, SpeakerXIcon } from '../glyphs'
import { remaining, timecode } from '../timecode'

import strings from './i18n'

export const formatRate = (rate: number) => `${rate}×`

export type PlayerChromeProps = {
  title: string,
  // `S1E2 · The Circle` for an episode, a part or an extra's kind; nothing for a movie.
  subtitle?: string,
  paused: boolean,
  position: number,
  duration: number,
  // How far the file is loaded, in seconds, for the seek bar's quieter track.
  buffered?: number,
  // A seek the keys are gathering and haven't made yet (the TV's 700 ms commit): drawn as if scrubbing.
  pending?: number | null,
  // Whether the transport is up. The close button and the transport come and go together.
  shown: boolean,
  onSeek: (seconds: number) => void,
  // Fires while the knob is dragged, with null once it is let go, so the host can hold the transport up.
  onScrub?: (seconds: number | null) => void,
  onTogglePlay: () => void,
  onSkip: (seconds: number) => void,
  // For a run of more than one item. Previous stays live at the first, where it starts it again.
  onPrevious?: () => void,
  onNext?: () => void,
  nextDisabled?: boolean,
  // The playback speed, marked beside the time left when it isn't 1.
  rate?: number,
  onClose: () => void,
  onOptions?: () => void,
  // The Options button, which its popout is anchored to.
  optionsRef?: Ref<HTMLButtonElement>,
  volume: number,
  muted: boolean,
  onVolume: (volume: number) => void,
  onToggleMute: () => void,
  // Left out where the browser has no Fullscreen API (iPhone Safari): the player fills the viewport anyway.
  onFullscreen?: () => void,
  fullscreen?: boolean,
  // Over the transport, at its end: Up Next or the pause-after chip.
  aside?: ReactNode,
  // Between the picture and the transport: subtitles, which rise with it.
  captions?: ReactNode,
}

const SKIP_SECONDS = 10
// The seek bar's arrow keys, as the player's own: 5 s, and 30 s with Shift.
const SEEK_STEP = 5
const SEEK_LARGE_STEP = 30

const ControlButton = ({ ref, icon, label, onClick, mirrored, disabled, className, 'data-testid': testId }: {
  ref?: Ref<HTMLButtonElement>,
  icon: Glyph,
  label: string,
  onClick?: () => void,
  mirrored?: boolean,
  disabled?: boolean,
  className?: string,
  'data-testid'?: string,
}) => (
  <Button
    ref={ref}
    intent="ghost"
    size="sm"
    aria-label={label}
    title={label}
    data-testid={testId}
    disabled={disabled}
    onClick={onClick}
    className={cn('p-2xs type-title md:p-xs', className)}
  >
    <Icon icon={icon} mirrored={mirrored} />
  </Button>
)

/*
  The TV's transport, for a pointer, a finger and a keyboard: the title (with the amber bars while
  paused), its subtitle, the seek bar with the time gone and the time left, and the buttons the
  remote's keys stand for. A close button at the top start, as Back is on the remote. Every control
  only asks: the host does the playing.
*/
export const PlayerChrome = ({
  title,
  subtitle,
  paused,
  position,
  duration,
  buffered,
  pending = null,
  shown,
  onSeek,
  onScrub,
  onTogglePlay,
  onSkip,
  onPrevious,
  onNext,
  nextDisabled = false,
  rate = 1,
  onClose,
  onOptions,
  optionsRef,
  volume,
  muted,
  onVolume,
  onToggleMute,
  onFullscreen,
  fullscreen = false,
  aside,
  captions,
}: PlayerChromeProps) => {
  const t = useStrings(strings)
  const [scrub, setScrub] = useState<number | null>(null)
  const at = scrub ?? pending ?? position
  const silent = muted || volume <= 0

  const scrubTo = (seconds: number | null) => {
    setScrub(seconds)
    onScrub?.(seconds)
  }

  return (
    <div data-slot="player-chrome" data-shown={shown || undefined} className="pointer-events-none absolute inset-0 flex flex-col justify-between">
      <div className={cn('relative flex items-center px-s pt-s md:px-l md:pt-m', shown ? 'transition-opacity duration-base ease-standard motion-reduce:transition-none' : 'invisible opacity-0')}>
        <div aria-hidden="true" className="absolute inset-x-0 top-0 -z-10 h-[200%] bg-linear-to-b from-ground-low/70 to-transparent" />
        <ControlButton icon={ArrowLeftIcon} label={t('player.close')} onClick={onClose} data-testid="player-close" className="pointer-events-auto rtl:-scale-x-100" />
      </div>

      <div className="flex flex-col">
        {aside && <div className="flex justify-end px-s pb-s md:px-l">{aside}</div>}
        {captions}
        {shown && (
          <div
            data-testid="player-transport"
            className="pointer-events-auto relative flex flex-col gap-xs px-s pb-s pt-l transition-opacity duration-base ease-standard starting:opacity-0 motion-reduce:transition-none md:px-l md:pb-m"
          >
            <div aria-hidden="true" className="absolute inset-x-0 -top-xl bottom-0 -z-10 bg-linear-to-t from-ground-low/92 via-ground-low/78 via-55% to-transparent" />
            <div className="flex min-w-0 items-center gap-s">
              {paused && (
                <span role="img" aria-label={t('player.paused')} data-testid="player-paused" className="flex shrink-0 gap-[0.25em] type-heading">
                  <span className="h-[0.9em] w-[0.28em] rounded-progress bg-label" />
                  <span className="h-[0.9em] w-[0.28em] rounded-progress bg-label" />
                </span>
              )}
              <h2 data-testid="player-title" className="m-0 min-w-0 truncate font-display type-heading text-text">{title}</h2>
            </div>
            {subtitle && <p data-testid="player-subtitle" className="m-0 truncate type-body font-medium text-text-body">{subtitle}</p>}
            <Slider
              data-testid="player-seek"
              label={t('player.seek')}
              min={0}
              max={duration > 0 ? duration : 1}
              step={SEEK_STEP}
              largeStep={SEEK_LARGE_STEP}
              value={Math.min(at, duration > 0 ? duration : 1)}
              buffered={buffered}
              disabled={duration <= 0}
              valueText={(value) => t('player.seek-value', { time: timecode(value), duration: timecode(duration) })}
              preview={timecode}
              onValueChange={scrubTo}
              onValueCommitted={(value) => {
                scrubTo(null)
                onSeek(value)
              }}
              className="mt-2xs"
            />
            <div className="flex justify-between tabular-nums type-body-s">
              <span data-testid="player-elapsed" className="text-text-body">{timecode(at)}</span>
              <span className="flex gap-s">
                {rate !== 1 && <span data-testid="player-rate" className="text-text-body">{formatRate(rate)}</span>}
                <span data-testid="player-remaining" className="text-text-soft">{remaining(at, duration)}</span>
              </span>
            </div>
            <div className="flex items-center justify-between gap-xs">
              <div className="flex items-center gap-2xs">
                <ControlButton
                  icon={paused ? PlayIcon : PauseIcon}
                  label={paused ? t('player.play') : t('player.pause')}
                  onClick={onTogglePlay}
                  data-testid="player-play-pause"
                  className="type-heading"
                />
                {onPrevious && <ControlButton icon={SkipBackIcon} label={t('player.previous')} onClick={onPrevious} data-testid="player-previous" />}
                {onNext && <ControlButton icon={SkipForwardIcon} label={t('player.next')} onClick={onNext} disabled={nextDisabled} data-testid="player-next" />}
                <ControlButton icon={ArrowClockwiseIcon} mirrored label={t('player.back')} onClick={() => onSkip(-SKIP_SECONDS)} data-testid="player-back" />
                <ControlButton icon={ArrowClockwiseIcon} label={t('player.forward')} onClick={() => onSkip(SKIP_SECONDS)} data-testid="player-forward" />
                <ControlButton
                  icon={silent ? SpeakerXIcon : SpeakerHighIcon}
                  label={silent ? t('player.unmute') : t('player.mute')}
                  onClick={onToggleMute}
                  data-testid="player-mute"
                />
                <div className="hidden w-[8rem] md:block">
                  <Slider
                    data-testid="player-volume"
                    label={t('player.volume')}
                    min={0}
                    max={100}
                    step={5}
                    value={silent ? 0 : Math.round(volume * 100)}
                    onValueChange={(value) => onVolume(value / 100)}
                  />
                </div>
              </div>
              <div className="flex items-center gap-2xs">
                {onOptions && <ControlButton ref={optionsRef} icon={DotsThreeIcon} label={t('player.options')} onClick={onOptions} data-testid="player-options" />}
                {onFullscreen && (
                  <ControlButton
                    icon={fullscreen ? CornersInIcon : CornersOutIcon}
                    label={fullscreen ? t('player.exit-fullscreen') : t('player.fullscreen')}
                    onClick={onFullscreen}
                    data-testid="player-fullscreen"
                  />
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
