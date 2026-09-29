import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'

import { PipLayer } from '@cardinalapps/ui/src/components/features/VideoPlayer'
import useVideoDriver from '@cardinalapps/ui/src/hooks/useVideoDriver'

type VideoPlayerHostProps = {
  // The id AppBase renders its root with, which is where the theme's variables are defined
  appElementId: string,
}

/**
 * Cinema's video playback: the driver that plays every open player, and the windows that show
 * them. The driver is mounted here, once, for the life of the app.
 *
 * AppBase renders no children, so the windows are mounted from here and portalled into the app's
 * own element: every colour in the player comes from theme variables that are declared on that
 * element, and a layer mounted outside it draws itself unthemed.
 */
const VideoPlayerHost = ({ appElementId }: VideoPlayerHostProps) => {
  const [host, setHost] = useState<HTMLElement | null>(null)

  useVideoDriver()

  useEffect(() => {
    setHost(document.getElementById(appElementId))
  }, [appElementId])

  if (!host) {
    return null
  }

  return createPortal(<PipLayer />, host)
}

export default VideoPlayerHost
