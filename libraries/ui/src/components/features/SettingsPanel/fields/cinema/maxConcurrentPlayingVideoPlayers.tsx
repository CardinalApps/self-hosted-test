import { useEffect } from 'react'
import { getSetting } from '@cardinalapps/app-settings/src'

import NumberInput from '../../../../forms/NumberInput'

import { useAppDispatch } from '../../../../../hooks/useAppDispatch'
import { useAppSelector } from '../../../../../hooks/useAppSelector'
import { settingsSelectors } from '../../../../../store/slices/settings'
import { videoActions, videoSelectors } from '../../../../../store/slices/video'
import { VIDEO_STATUS } from '../../../../../store/slices/video/constants'

const maxConcurrentPlayingVideoPlayers = (app, lang) => {
  const dispatch = useAppDispatch()
  const players = useAppSelector(videoSelectors.playerList)

  const maxPlayersFactory = getSetting('max_concurrent_video_players')
  const maxPlayers = maxPlayersFactory(app, lang)

  const fieldFactory = getSetting('max_concurrent_playing_video_players')
  const fieldObj = fieldFactory(app, lang)

  const {
    [maxPlayers.slug]: maxPlayersSetting,
    [fieldObj.slug]: maxPlayingSetting,
  } = useAppSelector(settingsSelectors.current)

  // Lowering the number pauses whichever players started playing longest ago, straight away
  useEffect(() => {
    const playing = players
      .filter((player) => player.status === VIDEO_STATUS.PLAYING)
      .sort((a, b) => (a.playbackStartedAt ?? 0) - (b.playbackStartedAt ?? 0))
    const excess = playing.length - (maxPlayingSetting as number)

    playing.slice(0, Math.max(0, excess)).forEach((player) => {
      dispatch(videoActions.pause({ playerId: player.id }))
    })
  }, [maxPlayingSetting])

  return Object.freeze({
    ...fieldObj,
    render: ({ value, onChange }) => {
      return (
        <NumberInput
          name={fieldObj.slug}
          value={value || fieldObj.defaultValue}
          min={1}
          max={parseInt(maxPlayersSetting as string) || 1}
          onChange={(val) => onChange(val)}
        />
      )
    },
  })
}

export default maxConcurrentPlayingVideoPlayers
