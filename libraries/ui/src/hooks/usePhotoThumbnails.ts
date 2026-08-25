import { useEffect, useMemo, useState } from 'react'

import mediaServerAPI from '../lib/mediaServer/mediaServerAPI'
import queryParams from '../lib/net/queryParams'

export type PhotoThumbnailRequest = {
  photoId: string | number,
  size?: string,
}

/**
 * Loads several photo thumbnails at once, keyed by photo id.
 *
 * Thumbnails are behind the Media Server's auth, so they can't be handed
 * straight to an `<img src>`; each one is fetched and turned into an object
 * URL. Photos whose thumbnail can't be loaded are simply absent from the map,
 * leaving the caller to draw its own placeholder.
 */
export function usePhotoThumbnails(
  requests: PhotoThumbnailRequest[] = [],
  defaultSize: string = 'small_nocrop',
): Record<string, string> {
  const [srcs, setSrcs] = useState<Record<string, string>>({})

  // Re-load only when the set of photos actually changes, not on every render
  const requestKey = requests.map(({ photoId, size }) => `${photoId}:${size || defaultSize}`).join(',')
  const wanted = useMemo(() => requests, [requestKey])

  useEffect(() => {
    if (!wanted.length) {
      setSrcs({})
      return
    }

    let stale = false
    const created: string[] = []

    Promise.all(wanted.map(async ({ photoId, size }): Promise<[string, string | null]> => {
      try {
        const { blobUrl } = await mediaServerAPI<{ blobUrl: string }>(
          queryParams(`/photo/${photoId}/thumbnail`, { size: size || defaultSize }),
          'GET',
          { blob: true },
        )
        created.push(blobUrl)
        return [String(photoId), blobUrl]
      } catch {
        return [String(photoId), null]
      }
    }))
      .then((loaded) => {
        if (!stale) {
          setSrcs(Object.fromEntries(loaded.filter(([, src]) => !!src)))
        }
      })

    return () => {
      stale = true
      created.forEach((blobUrl) => URL.revokeObjectURL(blobUrl))
    }
  }, [wanted, defaultSize])

  return srcs
}

export default usePhotoThumbnails
