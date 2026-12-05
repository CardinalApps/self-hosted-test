import { useEffect, useState } from 'react'

import { useStrings } from '../../../../hooks/useStrings'
import { cn } from '../../../forms/recipes'
import { Slider } from '../../../forms/Slider'
import { timecode } from '../../timecode'
import { usePlaybackProgress, usePlayerStatus, usePlayerTransport } from '../hooks'
import strings from '../PlayerBar/i18n'

export type ScrubberProps = {
  playerId: string,
  className?: string,
}

// How long a seek is held on screen while the Howl's playhead catches up with it.
const SETTLE_MS = 1500

const UNKNOWN = '--:--'

/*
  The time gone, the seek bar and the length. Over the bar, the time gone shows the time under the
  pointer instead, in ink. The bar follows the playhead every quarter second;
  a drag or a key moves only the bar, and the stream seeks when it lets go, as the legacy
  scrubber did. The seek is held until the playhead reaches it, so the thumb doesn't jump back.
  While the next track loads the bar stays focusable and does nothing, so a key that ends the
  track (End) keeps focus where it was.
*/
export const Scrubber = ({ playerId, className }: ScrubberProps) => {
  const t = useStrings(strings)
  const { player, track } = usePlayerStatus(playerId)
  const trackDuration = typeof track?.duration === 'number' ? track.duration : 0
  const { seconds, buffered, duration } = usePlaybackProgress(playerId, player?.trackId, trackDuration)
  const transport = usePlayerTransport(playerId)
  const [dragging, setDragging] = useState<number | null>(null)
  const [settling, setSettling] = useState<{ at: number, since: number } | null>(null)
  const [hovered, setHovered] = useState<number | null>(null)

  useEffect(() => {
    if (settling && (Math.abs(seconds - settling.at) < 1 || Date.now() - settling.since > SETTLE_MS)) {
      setSettling(null)
    }
  }, [seconds, settling])

  useEffect(() => {
    setDragging(null)
    setSettling(null)
  }, [player?.trackId])

  const position = dragging ?? settling?.at ?? seconds
  const known = duration > 0
  const shown = dragging === null && hovered !== null && known ? hovered : position

  return (
    <div data-testid="player-scrubber" className={cn('flex w-full items-center gap-xs', className)}>
      <time
        data-testid="player-time-elapsed"
        data-hovered={shown !== position || undefined}
        className="w-[3.25rem] shrink-0 text-end font-text text-(length:--cb-type-label-font-size) text-text-soft tabular-nums data-hovered:text-text"
      >
        {timecode(shown)}
      </time>
      <Slider
        variant="thin"
        label={t('player-bar.seek')}
        min={0}
        max={known ? duration : 1}
        step={1}
        largeStep={10}
        value={known ? Math.min(position, duration) : 0}
        buffered={known ? Math.min(buffered, duration) : undefined}
        valueText={(value) => (known ? t('player-bar.seek-value', { position: timecode(value), duration: timecode(duration) }) : UNKNOWN)}
        onHover={setHovered}
        onValueChange={(value) => setDragging(known ? value : null)}
        onValueCommitted={(value) => {
          if (!known) {
            return
          }
          transport.seek(value)
          setSettling({ at: value, since: Date.now() })
          setDragging(null)
        }}
        data-testid="player-seek"
      />
      <time data-testid="player-time-total" className="w-[3.25rem] shrink-0 font-text text-(length:--cb-type-label-font-size) text-text-soft tabular-nums">
        {known ? timecode(duration) : UNKNOWN}
      </time>
    </div>
  )
}
