import { useAppSelector } from '../../../../hooks/useAppSelector'
import { audioSelectors } from '../../../../store/slices/music'

export type PlayerPaging = {
  // Whether there is more than one player to page through, and somewhere to hand the choice.
  canPage: boolean,
  index: number,
  count: number,
  previous: () => void,
  next: () => void,
}

/**
 * Pages the shown player through every player, wrapping at both ends. The shown player belongs to
 * whoever renders it, so the choice goes back through `onSwitch`.
 */
export const usePlayerPaging = (playerId?: string, onSwitch?: (playerId: string) => void): PlayerPaging => {
  const joined = useAppSelector(audioSelectors.playerIds)
  const ids = joined ? joined.split(',') : []
  const index = playerId ? ids.indexOf(playerId) : -1
  const count = ids.length

  const go = (step: 1 | -1) => {
    if (!onSwitch || count < 2) {
      return
    }
    onSwitch(ids[(index + step + count) % count])
  }

  return {
    canPage: count > 1 && !!onSwitch,
    index,
    count,
    previous: () => go(-1),
    next: () => go(1),
  }
}
