import { useEffect, useState } from 'react'
import mediaServerAPI from '../lib/mediaServer/mediaServerAPI'
import queryParams from '../lib/net/queryParams'
import { useRevokeObjectUrls } from './useRevokeObjectUrls'

export type ReleaseCoverSize = 'small_nocrop' | 'medium_nocrop'

/*
 * Releases the server answered a 404 for, per size. A release with no artwork 404s for the
 * life of the library, and the endpoint sends no-cache, so without this every page that draws
 * that release asks for its cover again on every render - one relay round trip each time.
 */
const missingCovers = new Set<string>()

const missingCoverKey = (releaseId: string | number, size: ReleaseCoverSize) => `${releaseId}:${size}`

/**
 * Whether the server has already said it has no cover of this size for this release.
 */
export const isCoverKnownMissing = (releaseId: string | number, size: ReleaseCoverSize): boolean => (
  missingCovers.has(missingCoverKey(releaseId, size))
)

/**
 * Remember a 404. Any other failure is about the request rather than the cover, and is worth
 * asking again for.
 */
export const rememberMissingCover = (releaseId: string | number, size: ReleaseCoverSize, error?: unknown): void => {
  if (error !== undefined && (error as { status?: number })?.status !== 404) {
    return
  }

  missingCovers.add(missingCoverKey(releaseId, size))
}

// Only for tests; nothing in the app forgets a 404 for the life of the session.
export const forgetMissingCovers = (): void => {
  missingCovers.clear()
}

export function useReleaseCover(releaseId: string | number, size: ReleaseCoverSize = 'small_nocrop'): [string, { coverIsLoading: boolean }] {
  const [imageSrc, setImageSrc] = useState<string>()
  const [coverIsLoading, setCoverIsLoading] = useState<boolean>(true)

  useEffect(() => {
    /* A release with no artwork never asks for a cover, so nothing would otherwise clear the
       loading flag, and callers waiting on it (to draw a placeholder) would wait forever. */
    if (!releaseId || isCoverKnownMissing(releaseId, size)) {
      setImageSrc(null)
      setCoverIsLoading(false)
      return
    }

    let stale = false

    setCoverIsLoading(true)
    mediaServerAPI<{
      blobUrl: string,
    }>(queryParams(`/music/releases/${releaseId}/cover`, { size }), 'GET', { blob: true })
      .then((response) => {
        // A request that failed without throwing answers with nothing: no artwork, as for a 404.
        const blobUrl = response?.blobUrl
        if (stale) {
          if (blobUrl) {
            URL.revokeObjectURL(blobUrl)
          }
        } else {
          setImageSrc(blobUrl ?? null)
        }
      })
      .catch((error) => {
        rememberMissingCover(releaseId, size, error)

        if (!stale) {
          setImageSrc(null)
        }
        if ((error as { status?: number })?.status !== 404) {
          console.error(error)
        }
      })
      .finally(() => {
        if (!stale) {
          setCoverIsLoading(false)
        }
      })

    return () => {
      stale = true
    }
  }, [releaseId, size])

  useRevokeObjectUrls([imageSrc])

  return [imageSrc, { coverIsLoading }]
}
