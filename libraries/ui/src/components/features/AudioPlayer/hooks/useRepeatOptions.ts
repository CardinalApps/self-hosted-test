import { useAppDispatch } from '../../../../hooks/useAppDispatch'
import { useAppSelector } from '../../../../hooks/useAppSelector'
import { useGetQueueItemsQuery } from '../../../../store/apis/playbackQueues'
import { audioActions, audioSelectors } from '../../../../store/slices/music'
import { REPEAT_MODE } from '../../../../store/slices/music/constants'
import type { RepeatMode } from '../../../../store/slices/music/constants'

export type RepeatOptions = {
  repeat: RepeatMode,
  // In cycle order: off, queue (only when the queue has more than one item), track.
  options: RepeatMode[],
  set: (mode: RepeatMode) => void,
  // The next option after the current one, wrapping.
  cycle: () => void,
}

/**
 * A player's repeat mode and the modes on offer. Looping the queue needs more than one item to
 * loop, so the queue's total (the lightest read that carries it) gates that option.
 */
export const useRepeatOptions = (playerId?: string): RepeatOptions => {
  const dispatch = useAppDispatch()
  const player = useAppSelector((state) => (playerId ? audioSelectors.players(state)?.[playerId] : undefined))
  const queueId = player?.queue?.queueId
  const { data } = useGetQueueItemsQuery({ queueId: queueId ?? '', includeCurrentItemInReturn: false }, { skip: !queueId })
  const multiItemQueue = (data?.[1] ?? 0) > 1
  const repeat = player?.repeat ?? REPEAT_MODE.OFF

  const options: RepeatMode[] = [
    REPEAT_MODE.OFF,
    ...(multiItemQueue ? [REPEAT_MODE.QUEUE] : []),
    REPEAT_MODE.TRACK,
  ]

  const set = (mode: RepeatMode) => {
    if (playerId) {
      dispatch(audioActions.setRepeat({ playerId, repeat: mode }))
    }
  }

  return {
    repeat,
    options,
    set,
    cycle: () => {
      const at = options.indexOf(repeat)
      set(options[(at + 1) % options.length])
    },
  }
}
