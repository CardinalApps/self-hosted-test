import { getSetting } from '@cardinalapps/app-settings/src'

import NumberInput from '../../../../forms/NumberInput'

import { useAppSelector } from '../../../../../hooks/useAppSelector'
import { settingsSelectors } from '../../../../../store/slices/settings'

import { useMaxPlayingLimit } from './useAudioStreamLimits'

const maxConcurrentPlayingAudioStreams = (app, lang) => {
  useMaxPlayingLimit()

  const maxPlayersFactory = getSetting('max_concurrent_audio_streams')
  const maxPlayers = maxPlayersFactory(app, lang)

  const fieldFactory = getSetting('max_concurrent_playing_audio_streams')
  const fieldObj = fieldFactory(app, lang)

  const {
    [maxPlayers.slug]: maxPlayersSetting,
  } = useAppSelector(settingsSelectors.current)

  return Object.freeze({
    ...fieldObj,
    render: ({ value, onChange }) => {
      return (
        <NumberInput
          name={fieldObj.slug}
          value={value || fieldObj.defaultValue}
          min={1}
          max={parseInt(maxPlayersSetting as string)}
          onChange={(val) => onChange(val)}
        />
      )
    },
  })
}

export default maxConcurrentPlayingAudioStreams
