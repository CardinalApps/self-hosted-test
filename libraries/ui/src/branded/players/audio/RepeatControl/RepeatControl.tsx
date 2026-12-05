import { useStrings } from '../../../../hooks/useStrings'
import { REPEAT_MODE } from '../../../../store/slices/music/constants'
import { RepeatIcon, RepeatOnceIcon } from '../glyphs'
import { useRepeatOptions } from '../hooks'
import { PlayerButton } from '../PlayerButton'
import strings from '../PlayerBar/i18n'

/*
  Repeat, which steps off, queue, track and round again, as the legacy control did; queue is left
  out while there is nothing to loop. Off is soft; on is in ink and marked, the one-track mode
  with its own glyph.
*/
export const RepeatControl = ({ playerId }: { playerId: string }) => {
  const t = useStrings(strings)
  const { repeat, cycle } = useRepeatOptions(playerId)
  const mode = t.dynamic(`player-bar.repeat.${repeat}`, repeat)

  return (
    <PlayerButton
      icon={repeat === REPEAT_MODE.TRACK ? RepeatOnceIcon : RepeatIcon}
      label={t('player-bar.repeat-state', { mode })}
      on={repeat !== REPEAT_MODE.OFF}
      onClick={cycle}
      data-testid="player-repeat"
      data-repeat={repeat}
    />
  )
}
