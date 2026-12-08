import { useEffect, useMemo, useState } from 'react'

import mediaServerAPI from '../lib/mediaServer/mediaServerAPI'
import queryParams from '../lib/net/queryParams'
import { useRevokeObjectUrls } from './useRevokeObjectUrls'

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

    Promise.all(wanted.map(async ({ photoId, size }): Promise<[string, string | null]> => {
      try {
        const { blobUrl } = await mediaServerAPI<{ blobUrl: string }>(
          queryParams(`/photo/${photoId}/thumbnail`, { size: size || defaultSize }),
          'GET',
          { blob: true },
        )
        return [String(photoId), blobUrl]
      } catch {
        return [String(photoId), null]
      }
    }))
      .then((loaded) => {
        const found = loaded.filter(([, src]) => !!src)

        if (stale) {
          found.forEach(([, src]) => URL.revokeObjectURL(src))
        } else {
          setSrcs(Object.fromEntries(found))
        }
      })

    return () => {
      stale = true
    }
  }, [wanted, defaultSize])

  useRevokeObjectUrls(Object.values(srcs))

  return srcs
}

export default usePhotoThumbnails
