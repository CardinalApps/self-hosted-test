import { useEffect, useRef } from 'react'
import { useLocation } from 'react-router-dom'

// After this long without a heading, focus goes to the page's region instead.
const HEADING_WAIT_MS = 2000

/*
  The page's name for the browser and for assistive technology: the tab reads "<the page's h1> ·
  <app>", kept to the heading as it loads (an artist's name arrives after the page). On moving to
  another page, focus goes to its h1 once it shows (to the page's region if it never does), unless
  the person has already moved focus themselves.
*/
const usePageAnnouncement = (appName: string) => {
  const { pathname } = useLocation()
  const shown = useRef<string | null>(null)

  useEffect(() => {
    const main = document.querySelector<HTMLElement>('[data-slot="app-shell"] main')
    if (!main) {
      return undefined
    }

    const moved = shown.current !== null && shown.current !== pathname
    shown.current = pathname
    const from = document.activeElement
    const before = main.querySelector('h1')
    const beforeWords = before?.textContent
    let focused = !moved

    const ours = () => document.activeElement === from || document.activeElement === document.body

    const update = () => {
      const heading = main.querySelector('h1')
      const words = heading?.textContent?.trim()
      document.title = words && words !== appName ? `${words} · ${appName}` : appName

      if (!focused && heading && words && (heading !== before || heading.textContent !== beforeWords)) {
        focused = true
        if (ours()) {
          if (!heading.hasAttribute('tabindex')) {
            heading.setAttribute('tabindex', '-1')
          }
          heading.focus({ preventScroll: true })
        }
      }
    }

    update()
    const observer = new MutationObserver(update)
    observer.observe(main, { childList: true, subtree: true, characterData: true })
    const fallback = window.setTimeout(() => {
      if (!focused) {
        focused = true
        if (ours()) {
          main.focus({ preventScroll: true })
        }
      }
    }, HEADING_WAIT_MS)

    return () => {
      observer.disconnect()
      window.clearTimeout(fallback)
    }
  }, [pathname, appName])
}

export default usePageAnnouncement
