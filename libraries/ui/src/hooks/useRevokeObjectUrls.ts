import { useEffect, useRef } from 'react'

/**
 * Revokes object URLs once nothing renders them: each one after the commit that drops it from
 * `urls`, and the rest on unmount. Waiting for that commit keeps an image on screen until the
 * one replacing it has a URL of its own.
 *
 * URLs that never reach `urls` (a response that arrived for a stale request) are the caller's
 * to revoke.
 */
export function useRevokeObjectUrls(urls: Array<string | null | undefined>): void {
  const held = useRef<Set<string>>(new Set())
  const key = urls.filter(Boolean).join(' ')

  useEffect(() => {
    const current = new Set(key ? key.split(' ') : [])

    held.current.forEach((url) => {
      if (!current.has(url)) {
        URL.revokeObjectURL(url)
      }
    })
    held.current = current
  }, [key])

  useEffect(() => () => {
    held.current.forEach((url) => URL.revokeObjectURL(url))
    held.current = new Set()
  }, [])
}
