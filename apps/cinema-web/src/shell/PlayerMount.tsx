import { useToast } from '@cardinalapps/branding/toast'
import { DevCrash, LayerCrashGuard } from '@cardinalapps/ui/shell/ScreenMessage'
import { useAppDispatch } from '@cardinalapps/ui/src/hooks/useAppDispatch'
import { useAppSelector } from '@cardinalapps/ui/src/hooks/useAppSelector'
import { useStrings } from '@cardinalapps/ui/src/hooks/useStrings'
import { videoActions, videoSelectors } from '@cardinalapps/ui/src/store/slices/video'

import { PlayerHost } from '../player'
import { pending, usePending } from '../player/pending'
import strings from './i18n'

/*
  Where the player lives: once, over the whole signed-in app, outside the routes, so playback
  survives a page change. A player that crashes closes, says so, and leaves the page under it as it
  was; the next play starts it afresh.
*/
const PlayerMount = () => {
  const t = useStrings(strings)
  const toast = useToast()
  const dispatch = useAppDispatch()
  const focused = useAppSelector(videoSelectors.focusedPlayerId)
  const waiting = usePending()

  const onCrash = () => {
    pending.cancel()
    dispatch(videoActions.closeAll())
    toast.add({ tone: 'bad', title: t('shell.player-crash.title'), body: t('shell.player-crash.body') })
  }

  return (
    <LayerCrashGuard resetKey={`${focused ?? ''}|${waiting?.ticket ?? ''}`} onCrash={onCrash}>
      <PlayerHost />
      {focused && <DevCrash at="player" />}
    </LayerCrashGuard>
  )
}

export default PlayerMount
