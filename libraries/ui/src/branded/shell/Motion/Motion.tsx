import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { useLocation, useNavigationType } from 'react-router-dom'

/*
  Entrances: what a page shows fades in and rises a little as it first appears. An element with
  `enter` (or `enterFade`) only animates when it mounts inside an `Entrance` that is still entering,
  so a virtual grid's rows that mount on scroll, and a page restored by Back, simply appear. The
  brand's reduced-motion durations are zero, so under reduced motion nothing moves at all.
*/

const timing = [
  'duration-slow ease-standard',
  '[transition-delay:calc(var(--cb-motion-duration-fast)*(var(--enter-row,0)+var(--enter-col,0)))]',
].join(' ')

// Fades in and rises a space step, after the delay its place in a stagger gives it.
export const enter = `transition-[opacity,translate] ${timing} in-data-entering:starting:opacity-0 in-data-entering:starting:[translate:0_var(--cb-space-xs)]`

// Fades in where it is: a backdrop, a spinner.
export const enterFade = `transition-opacity ${timing} in-data-entering:starting:opacity-0`

/*
  On a list or rail: its children enter one after another, a fifth of the brand's fast duration
  apart, to the eighth; the rest with the eighth.
*/
export const staggerCols = [
  '[&>*:nth-child(2)]:[--enter-col:0.2]',
  '[&>*:nth-child(3)]:[--enter-col:0.4]',
  '[&>*:nth-child(4)]:[--enter-col:0.6]',
  '[&>*:nth-child(5)]:[--enter-col:0.8]',
  '[&>*:nth-child(6)]:[--enter-col:1]',
  '[&>*:nth-child(7)]:[--enter-col:1.2]',
  '[&>*:nth-child(n+8)]:[--enter-col:1.4]',
].join(' ')

// On a stack of rails or sections: each child, and the staggered children in it, half a step after the one above.
export const staggerRows = [
  '[&>*:nth-child(2)]:[--enter-row:0.5]',
  '[&>*:nth-child(3)]:[--enter-row:1]',
  '[&>*:nth-child(4)]:[--enter-row:1.5]',
  '[&>*:nth-child(n+5)]:[--enter-row:2]',
].join(' ')

// How long after its content is ready a page stops entering; past the longest stagger and duration.
export const SETTLE_MS = 1600

const documentStart = { key: undefined as string | undefined, left: false }

const isFirstPage = (key: string) => {
  documentStart.key ??= key

  return key === documentStart.key && !documentStart.left
}

/*
  Whether a page arriving now enters: it does when it was navigated to, or is the first page the
  document opened, and not when Back or Forward brought it back.
*/
export const useEntrance = (ready: boolean, resetKey?: unknown) => {
  const navigationType = useNavigationType()
  const { key } = useLocation()
  const arrives = () => navigationType !== 'POP' || isFirstPage(key)
  const [state, setState] = useState(() => ({ resetKey, entering: arrives() }))

  let { entering } = state
  if (state.resetKey !== resetKey) {
    entering = arrives()
    setState({ resetKey, entering })
  }

  useEffect(() => {
    if (documentStart.key !== undefined && key !== documentStart.key) {
      documentStart.left = true
    }
  }, [key])

  useEffect(() => {
    if (!entering || !ready) {
      return undefined
    }

    const settle = () => setState((was) => (was.entering ? { ...was, entering: false } : was))
    const timer = window.setTimeout(settle, SETTLE_MS)
    /* Scrolling the page settles it at once, so rows a scroll brings in don't enter; armed a frame on,
       past the content's first paint. In the capture phase, because a virtual grid draws its new rows
       in its own scroll listener, and has to find the page already settled. */
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => window.addEventListener('scroll', settle, { passive: true, once: true, capture: true }))
    })

    return () => {
      window.clearTimeout(timer)
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll', settle, { capture: true })
    }
  }, [entering, ready])

  return entering
}

export type EntranceProps = {
  // The page's content is on screen, not its loading state: entering ends a little after.
  ready: boolean,
  // Another title in the same page (a movie opened from a movie): it enters again.
  resetKey?: unknown,
  children?: ReactNode,
}

// Round a page: what mounts inside it with `enter` enters while the page arrives.
export const Entrance = ({ ready, resetKey, children }: EntranceProps) => {
  const entering = useEntrance(ready, resetKey)

  return (
    <div data-slot="entrance" data-entering={entering || undefined} className="contents">
      {children}
    </div>
  )
}
