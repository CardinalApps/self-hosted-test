import { useEffect, useState } from 'react'

export const MAIN = 'app-shell-main'

// The page is scrolled away from its top, so what passes under the header shows there.
export const useScrolled = () => {
  const [scrolled, setScrolled] = useState(false)

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 0)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })

    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  return scrolled
}
