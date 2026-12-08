import { getSetting } from '@cardinalapps/app-settings/src'

import NumberInput from '../../../../forms/NumberInput'

import { useMaxPlayersLimit } from './useAudioStreamLimits'

const maxConcurrentAudioStreams = (app, lang) => {
  useMaxPlayersLimit()

  const fieldFactory = getSetting('max_concurrent_audio_streams')
  const fieldObj = fieldFactory(app, lang)

  return Object.freeze({
    ...fieldObj,
    render: ({ value, onChange }) => {
      return (
        <NumberInput
          name={fieldObj.slug}
          value={value || fieldObj.defaultValue}
          min={1}
          max={10}
          onChange={(val) => onChange(val)}
        />
      )
    },
  })
}

export default maxConcurrentAudioStreams
