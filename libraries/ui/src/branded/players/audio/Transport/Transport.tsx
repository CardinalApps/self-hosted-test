import type { ReactNode } from 'react'
import { Spinner } from '@cardinalapps/branding/spinner'

import { useStrings } from '../../../../hooks/useStrings'
import { usePlayerStatus, usePlayerTransport } from '../hooks'
import { PauseFillIcon, PlayFillIcon, SkipBackFillIcon, SkipForwardFillIcon } from '../glyphs'
import { PlayerButton } from '../PlayerButton'
import strings from '../PlayerBar/i18n'

export type TransportProps = {
  playerId: string,
  // Previous track; a phone's bar leaves it to its "more" menu.
  previous?: boolean,
  // Quieter controls either side of the three, such as speed and repeat.
  start?: ReactNode,
  end?: ReactNode,
  className?: string,
}

/*
  Previous, play or pause, next: the controls people use most, in ink and a size up from the rest.
  Play and pause are one button, so focus stays on it as it turns; while the track or its stream
  loads it shows a spinner and does nothing, as the legacy player's did.
*/
export const Transport = ({ playerId, previous = true, start, end, className }: TransportProps) => {
  const t = useStrings(strings)
  const { status } = usePlayerStatus(playerId)
  const transport = usePlayerTransport(playerId)
  const playing = status === 'playing'
  const loading = status === 'loading'

  let label = t('player-bar.play')
  if (loading) {
    label = t('player-bar.loading')
  } else if (playing) {
    label = t('player-bar.pause')
  }

  return (
    <div data-testid="player-transport" data-state={status} className={`flex items-center justify-center gap-2xs ${className ?? ''}`}>
      {start}
      {previous && (
        <PlayerButton tone="main" icon={SkipBackFillIcon} label={t('player-bar.previous')} onClick={() => { void transport.previous() }} data-testid="player-previous" />
      )}
      <PlayerButton
        tone="main"
        size="l"
        icon={playing ? PauseFillIcon : PlayFillIcon}
        label={label}
        busy={loading ? <Spinner label={null} /> : undefined}
        onClick={() => {
          if (loading) {
            return
          }
          if (playing) {
            transport.pause()
          } else {
            transport.play()
          }
        }}
        data-testid="player-play-pause"
        data-state={status}
      />
      <PlayerButton tone="main" icon={SkipForwardFillIcon} label={t('player-bar.next')} onClick={transport.next} data-testid="player-next" />
      {end}
    </div>
  )
}
