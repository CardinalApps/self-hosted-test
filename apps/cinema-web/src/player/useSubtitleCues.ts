import { useEffect, useMemo, useState } from 'react'
import { cuesAt, parseVtt } from '@cardinalapps/ui/players/SubtitleView'
import type { Cue } from '@cardinalapps/ui/players/SubtitleView'

import { loadSubtitle } from './sources'

/*
  The lines of the chosen subtitle showing at `position`, drawn by the app as the TV's are. The file
  is fetched once per choice; a choice made again while one loads wins.
*/
export default function useSubtitleCues(videoId: string | undefined, trackId: string | null, position: number): string[] {
  const [loaded, setLoaded] = useState<{ key: string, cues: Cue[] } | null>(null)
  const key = videoId && trackId ? `${videoId}|${trackId}` : null

  useEffect(() => {
    if (!key || !videoId || !trackId) {
      return undefined
    }

    let live = true

    void loadSubtitle(videoId, trackId).then((text) => {
      if (live) {
        setLoaded({ key, cues: text ? parseVtt(text) : [] })
      }
    })

    return () => {
      live = false
    }
  }, [key, videoId, trackId])

  const cues = loaded && loaded.key === key ? loaded.cues : null
  const second = Math.floor(position * 4) / 4

  return useMemo(() => (cues ? cuesAt(cues, second).map((cue) => cue.text) : []), [cues, second])
}
