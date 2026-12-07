import { useEffect, useState } from 'react'
import type { RefObject } from 'react'

const headerBottom = () => document.querySelector('[data-slot="app-pinned"]')?.getBoundingClientRect().bottom ?? 0

// Whether `el` has scrolled up under the pinned navigation.
export const useScrolledPast = (el: RefObject<HTMLElement | null>, active: boolean) => {
  const [scrolled, setScrolled] = useState(false)

  useEffect(() => {
    if (!active) {
      return undefined
    }
    let frame = 0
    const measure = () => {
      frame = 0
      setScrolled((el.current?.getBoundingClientRect().bottom ?? 0) < Math.max(headerBottom(), 0))
    }
    const schedule = () => { if (!frame) frame = requestAnimationFrame(measure) }

    measure()
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
    }
  }, [el, active])

  return scrolled
}
