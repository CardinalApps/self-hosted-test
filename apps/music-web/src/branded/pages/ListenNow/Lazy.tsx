import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'

// One viewport of lookahead below the screen, as the legacy page's blocks have.
const LOOKAHEAD = '0px 0px 100% 0px'

/*
  A block that stays its placeholder until it comes within a screen of the viewport, then mounts and
  stays mounted, so the page doesn't ask for every shelf at once.
*/
export const Lazy = ({ placeholder, children }: { placeholder: ReactNode, children: ReactNode }) => {
  const ref = useRef<HTMLDivElement>(null)
  const [near, setNear] = useState(typeof IntersectionObserver === 'undefined')

  useEffect(() => {
    if (near || !ref.current) {
      return undefined
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setNear(true)
      }
    }, { rootMargin: LOOKAHEAD })
    observer.observe(ref.current)

    return () => observer.disconnect()
  }, [near])

  return <div ref={ref} className="min-w-0">{near ? children : placeholder}</div>
}
