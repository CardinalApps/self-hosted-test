import { useAppDispatch } from '../../../../hooks/useAppDispatch'
import { useAppSelector } from '../../../../hooks/useAppSelector'
import { audioActions, audioSelectors } from '../../../../store/slices/music'

// The speeds on offer, within what browsers can pitch-preserve.
export const RATE_STEPS = [0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4] as const

export const formatRate = (rate: number) => `${rate}×`

export const usePlaybackRate = (playerId?: string) => {
  const dispatch = useAppDispatch()
  const rate = useAppSelector((state) => (playerId ? audioSelectors.players(state)?.[playerId]?.rate : undefined)) ?? 1

  return {
    rate,
    steps: RATE_STEPS,
    set: (value: number) => {
      if (playerId) {
        dispatch(audioActions.setRate({ playerId, rate: value }))
      }
    },
  }
}
