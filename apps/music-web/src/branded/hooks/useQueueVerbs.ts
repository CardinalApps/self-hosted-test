import { useAppDispatch } from '@cardinalapps/ui/src/hooks/useAppDispatch'
import { useAppSelector } from '@cardinalapps/ui/src/hooks/useAppSelector'
import { useSharedVisiblePlayer } from '@cardinalapps/ui/players/audio/hooks'
import { audioSelectors } from '@cardinalapps/ui/src/store/slices/music'
import play from '@cardinalapps/ui/src/store/slices/music/thunks/play'
import { useExtendQueueMutation } from '@cardinalapps/ui/src/store/apis/playbackQueues'

/**
 * Play, Play next and Add to queue, as the Artist and Release play modes offer them. The queue
 * verbs extend the queue behind the visible player (the one the bar and sidebar show); with nothing playing they start playback,
 * which is what "play next" means on an idle app. An empty list does nothing.
 */
export const useQueueVerbs = () => {
  const dispatch = useAppDispatch()
  const players = useAppSelector(audioSelectors.players)
  const [visiblePlayer] = useSharedVisiblePlayer()
  const [extendQueue] = useExtendQueueMutation()

  const playIds = (ids: string[]) => {
    if (ids.length) {
      dispatch(play({ trackIds: ids }))
    }
  }

  const extend = (ids: string[], insert: 'next' | 'end') => {
    if (!ids.length) {
      return
    }
    const activeQueueId = visiblePlayer ? players?.[visiblePlayer]?.queue?.queueId : undefined
    if (activeQueueId) {
      extendQueue({ queueId: activeQueueId, trackIds: ids, insert })
    } else {
      dispatch(play({ trackIds: ids }))
    }
  }

  return {
    play: playIds,
    playNext: (ids: string[]) => extend(ids, 'next'),
    addToQueue: (ids: string[]) => extend(ids, 'end'),
  }
}
