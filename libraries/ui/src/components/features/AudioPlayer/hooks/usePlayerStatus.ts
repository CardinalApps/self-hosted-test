import { useAppSelector } from '../../../../hooks/useAppSelector'
import { audioSelectors } from '../../../../store/slices/music'
import type { Player } from '../../../../store/slices/music'
import { PLAYBACK_STATE } from '../../../../store/slices/music/constants'
import { useGetMusicTrackQuery } from '../../../../store/apis/musicTracks'
import type { MusicTrackType } from '../../../../store/apis/musicTracks'

export type PlayerStatus = 'idle' | 'loading' | 'playing' | 'paused'

export type PlayerStatusResult = {
  player?: Player,
  track?: MusicTrackType,
  status: PlayerStatus,
}

/**
 * One player, the track it holds and what its transport should show. Loading covers both the
 * track's metadata and the stream, as the legacy player's spinner did.
 */
export const usePlayerStatus = (playerId?: string): PlayerStatusResult => {
  const player = useAppSelector((state) => (playerId ? audioSelectors.players(state)?.[playerId] : undefined))
  const { data: track, isLoading: trackLoading } = useGetMusicTrackQuery(
    { id: player?.trackId ?? '' },
    { skip: !player?.trackId },
  )

  if (!player) {
    return { status: 'idle' }
  }

  let status: PlayerStatus = 'idle'
  if (trackLoading || player.state === PLAYBACK_STATE.LOADING) {
    status = 'loading'
  } else if (player.state === PLAYBACK_STATE.PLAYING) {
    status = 'playing'
  } else if (player.state === PLAYBACK_STATE.PAUSED) {
    status = 'paused'
  }

  return { player, track, status }
}
