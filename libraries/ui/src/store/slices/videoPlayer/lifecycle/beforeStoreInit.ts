import { RootState } from '../../..'
import { LAYER_MODE, VIDEO_STATUS } from '../constants'

/* The whole store is cached to localStorage, so a tab that closed mid-film would otherwise reopen
   with a player floating over an app that has no element behind it. Only the settings a viewer
   expects to keep - volume, mute, playback rate, their subtitle pick - survive the reload. */
export default function beforeStoreInit(state: RootState) {
  const videoPlayer = state.videoPlayer

  if (!videoPlayer) {
    return
  }

  videoPlayer.sources = []
  videoPlayer.currentIndex = 0
  videoPlayer.status = VIDEO_STATUS.IDLE
  videoPlayer.positionSeconds = 0
  videoPlayer.durationSeconds = 0
  videoPlayer.layerMode = LAYER_MODE.HIDDEN
  videoPlayer.drift = null
  videoPlayer.driftSeconds = null
  videoPlayer.lastError = null
  videoPlayer.seekRequestId = 0
}
