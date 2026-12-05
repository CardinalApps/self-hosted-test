import { useStrings } from '../../../../hooks/useStrings'
import { cn } from '../../../forms/recipes'
import { Slider } from '../../../forms/Slider'
import { SpeakerHighIcon, SpeakerXIcon } from '../../glyphs'
import { SpeakerLowIcon } from '../glyphs'
import { useVolumeControl } from '../hooks'
import { PlayerButton } from '../PlayerButton'
import strings from '../PlayerBar/i18n'

const icons = {
  off: SpeakerXIcon,
  low: SpeakerLowIcon,
  high: SpeakerHighIcon,
}

export type VolumeControlProps = {
  playerId: string,
  // The slider takes the width it is given, as in the playback sidebar, instead of a short fixed one.
  stretch?: boolean,
  className?: string,
}

/*
  The speaker, which mutes and unmutes as the shortcut does, beside a volume slider. A drag is
  heard at once and stored when it lets go.
*/
export const VolumeControl = ({ playerId, stretch = false, className }: VolumeControlProps) => {
  const t = useStrings(strings)
  const volume = useVolumeControl(playerId)
  const percent = Math.round(volume.volume * 100)

  return (
    <div data-testid="player-volume" className={cn('flex items-center gap-2xs', className)}>
      <PlayerButton
        icon={icons[volume.level]}
        label={volume.level === 'off' ? t('player-bar.unmute') : t('player-bar.mute')}
        onClick={volume.toggleMute}
        data-testid="player-mute"
      />
      <div className={stretch ? 'min-w-0 flex-1 pe-xs' : 'w-[6rem]'}>
        <Slider
          variant="thin"
          tone="ink"
          label={t('player-bar.volume')}
          min={0}
          max={100}
          step={1}
          largeStep={10}
          value={percent}
          valueText={(value) => `${Math.round(value)}%`}
          onValueChange={(value) => volume.change(value / 100)}
          onValueCommitted={(value) => volume.commit(value / 100)}
          data-testid="player-volume-slider"
        />
      </div>
    </div>
  )
}
