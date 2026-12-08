import { useEffect } from 'react'
import { getSetting } from '@cardinalapps/app-settings/src'

import { useAppDispatch } from '../../../../../hooks/useAppDispatch'
import { useAppSelector } from '../../../../../hooks/useAppSelector'
import { settingsActions, settingsSelectors } from '../../../../../store/slices/settings'
import { videoActions, videoSelectors } from '../../../../../store/slices/video'

import NumberInput from '../../../../forms/NumberInput'

const maxConcurrentVideoPlayers = (app, lang) => {
  const dispatch = useAppDispatch()
  const players = useAppSelector(videoSelectors.playerList)

  const maxPlayingFactory = getSetting('max_concurrent_playing_video_players')
  const maxPlaying = maxPlayingFactory(app, lang)

  const fieldFactory = getSetting('max_concurrent_video_players')
  const fieldObj = fieldFactory(app, lang)

  const {
    [maxPlaying.slug]: maxPlayingSetting,
    [fieldObj.slug]: maxPlayersSetting,
  } = useAppSelector(settingsSelectors.current)

  // More players playing than there are players is not a setting that means anything
  useEffect(() => {
    if (maxPlayersSetting < maxPlayingSetting) {
      dispatch(settingsActions.set({
        key: maxPlaying.slug,
        value: maxPlayersSetting,
      }))
    }
  }, [maxPlayersSetting])

  // Lowering the number closes the oldest windows straight away
  useEffect(() => {
    const excess = players.length - (maxPlayersSetting as number)

    players.slice(0, Math.max(0, excess)).forEach((player) => {
      dispatch(videoActions.close({ playerId: player.id }))
    })
  }, [maxPlayersSetting])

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

export default maxConcurrentVideoPlayers
