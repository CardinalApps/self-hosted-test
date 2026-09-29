import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'

import { VideoPlayerLayer } from '@cardinalapps/ui/src/components/features/VideoPlayer'
import { useAppDispatch } from '@cardinalapps/ui/src/hooks/useAppDispatch'
import { useAppSelector } from '@cardinalapps/ui/src/hooks/useAppSelector'
import { appSelectors } from '@cardinalapps/ui/src/store/slices/app'
import { cinemaHistoryApi, useUpsertCinemaHistoryEntryMutation } from '@cardinalapps/ui/src/store/apis/cinemaHistory'

import type { VideoProgressReport } from '@cardinalapps/ui/src/components/features/VideoPlayer'

type VideoPlayerHostProps = {
  // The id AppBase renders its root with, which is where the theme's variables are defined
  appElementId: string,
}

/**
 * Puts the player layer inside the app rather than beside it.
 *
 * AppBase renders no children, so the layer is mounted from here and portalled into the app's own
 * element: every colour in the player comes from theme variables that are declared on that element,
 * and a layer mounted outside it draws itself unthemed.
 */
const VideoPlayerHost = ({ appElementId }: VideoPlayerHostProps) => {
  const dispatch = useAppDispatch()
  const kioskMode = useAppSelector(appSelectors.kioskMode)
  const [host, setHost] = useState<HTMLElement | null>(null)
  const [upsertHistoryEntry] = useUpsertCinemaHistoryEntryMutation()

  useEffect(() => {
    setHost(document.getElementById(appElementId))
  }, [appElementId])

  /* Progress reports are the only thing the player asks the app to do with playback. The position
     belongs to the account on the server, which is what makes a film resume on the next device. */
  const onProgress = async ({ videoId, queueItemId, positionSeconds, reason }: VideoProgressReport) => {
    // A kiosk is one account shared by every visitor, so nobody's viewing is kept
    if (!queueItemId || kioskMode) {
      return
    }

    const saved = upsertHistoryEntry({ queueItemId, videoId, seconds: positionSeconds })

    // The shelves sit out the reports that stream in while something plays, and catch up once when a viewing ends
    if (reason === 'unload' || reason === 'ended') {
      await saved
      dispatch(cinemaHistoryApi.util.invalidateTags(['CinemaHistory', 'CinemaWatchState']))
    }
  }

  if (!host) {
    return null
  }

  return createPortal(<VideoPlayerLayer onProgress={onProgress} />, host)
}

export default VideoPlayerHost
