import { MAX_CONCURRENT_VIDEO_PLAYERS, maxConcurrentVideoPlayersFactory } from './max_concurrent_video_players'
import {
  MAX_CONCURRENT_PLAYING_VIDEO_PLAYERS,
  maxConcurrentPlayingVideoPlayersFactory,
} from './max_concurrent_playing_video_players'
import { FREEFORM_PIP, freeformPipFactory } from './freeform_pip'

export const cinemaFields = {
  [MAX_CONCURRENT_VIDEO_PLAYERS]: maxConcurrentVideoPlayersFactory,
  [MAX_CONCURRENT_PLAYING_VIDEO_PLAYERS]: maxConcurrentPlayingVideoPlayersFactory,
  [FREEFORM_PIP]: freeformPipFactory,
}
