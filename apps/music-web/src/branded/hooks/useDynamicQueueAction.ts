import { useAppDispatch } from '@cardinalapps/ui/src/hooks/useAppDispatch'
import { useAppSelector } from '@cardinalapps/ui/src/hooks/useAppSelector'
import { audioSelectors } from '@cardinalapps/ui/src/store/slices/music'
import type { Player } from '@cardinalapps/ui/src/store/slices/music'
import { PLAYBACK_STATE } from '@cardinalapps/ui/src/store/slices/music/constants'
import { layoutActions, layoutSelectors } from '@cardinalapps/ui/src/store/slices/layout'
import type { DynamicQueueType, QueueSeedMediaType } from '@cardinalapps/ui/src/store/apis/playbackQueues'
import play from '@cardinalapps/ui/src/store/slices/music/thunks/play'
import { randomHexColor } from '@cardinalapps/ui/src/lib/color/randomHexColor'

export type DynamicQueueActionOptions = {
  type: DynamicQueueType,
  seedType?: QueueSeedMediaType,
  seedId?: string,
  // Tells this button's party from another's that starts the same queue. The queue type by default.
  buttonId?: string,
}

/**
 * The logic of DynamicQueueActionButton: start a dynamic queue (a brand-new server queue on every
 * press, optionally seeded by a release or artist), and whether this button is having its party:
 * a player of this queue type and seed is playing or loading, and this button was the last to
 * claim it. The party's gradient is kept per queue in `layout.actionButtons`, as legacy keeps it.
 */
export const useDynamicQueueAction = ({ type, seedType, seedId, buttonId }: DynamicQueueActionOptions) => {
  const dispatch = useAppDispatch()
  const players = useAppSelector(audioSelectors.players)
  const buttonName = buttonId ?? type
  const queueKey = `${type}:${seedId ?? ''}`
  const { [queueKey]: stored } = useAppSelector(layoutSelectors.actionButtons)

  const queuePlaying = !!Object.values(players).find((player: Player) => (
    player.queue?.dynamicType === type
    && (player.queue?.seedMediaId ?? null) === (seedId ?? null)
    && (player.state === PLAYBACK_STATE.PLAYING || player.state === PLAYBACK_STATE.LOADING)
  ))
  const isPartyTime = queuePlaying && !!stored?.gradientAnimation && stored?.activeButtonId === buttonName

  // Claims this queue's party for this button, with a fresh gradient.
  const claim = () => {
    const colors = Array.from({ length: 6 }, () => randomHexColor())
    const gradientAnimation = `linear-gradient(-45deg, ${colors.join(',')})`
    dispatch(layoutActions.setActionButton({ buttonName: queueKey, button: { gradientAnimation, activeButtonId: buttonName } }))
  }

  const start = () => {
    dispatch(play({
      queueType: 'dynamic',
      dynamicQueueType: type,
      ...(seedType && seedId ? { seedMediaType: seedType, seedMediaId: seedId } : {}),
    }))
  }

  // What a press does: the legacy button starts the queue, then its wrapper claims the party.
  const press = () => {
    start()
    claim()
  }

  return { press, start, claim, isPartyTime, gradient: isPartyTime ? stored?.gradientAnimation as string | undefined : undefined }
}
