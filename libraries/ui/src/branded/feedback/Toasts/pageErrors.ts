import { useEffect } from 'react'

/*
  The load errors a page is showing in its own place, by HTTP status (0 when nothing answered). A
  failed request raises the store's toast as well; the toast bridge drops it when the page already
  says so.
*/
const showing = new Map<number, number>()

export const pageShowsError = (status: number) => (showing.get(status) ?? 0) > 0

// Holds `status` as shown on the page while the caller is mounted. Nothing while `status` is undefined.
export const usePageError = (status: number | undefined) => {
  useEffect(() => {
    if (status === undefined) {
      return undefined
    }

    showing.set(status, (showing.get(status) ?? 0) + 1)

    return () => {
      const left = (showing.get(status) ?? 1) - 1
      if (left > 0) {
        showing.set(status, left)
      } else {
        showing.delete(status)
      }
    }
  }, [status])
}
