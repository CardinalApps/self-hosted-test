import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'

import { VideoPlayerLayer } from '@cardinalapps/ui/src/components/features/VideoPlayer'
import { useUpsertCinemaHistoryEntryMutation } from '@cardinalapps/ui/src/store/apis/cinemaHistory'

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
  const [host, setHost] = useState<HTMLElement | null>(null)
  const [upsertHistoryEntry] = useUpsertCinemaHistoryEntryMutation()

  useEffect(() => {
    setHost(document.getElementById(appElementId))
  }, [appElementId])

  /* Progress reports are the only thing the player asks the app to do with playback. The position
     belongs to the account on the server, which is what makes a film resume on the next device. */
  const onProgress = ({ videoId, queueItemId, positionSeconds }: VideoProgressReport) => {
    if (!queueItemId) {
      return
    }

    upsertHistoryEntry({ queueItemId, videoId, seconds: positionSeconds })
  }

  if (!host) {
    return null
  }

  return createPortal(<VideoPlayerLayer onProgress={onProgress} />, host)
}

export default VideoPlayerHost
