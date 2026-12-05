import { useEffect, useRef, useState } from 'react'

/*
  Ink laid over the ground in a few gentle steps, for a chart whose colours must be passed as values
  (the DiskMap's palette), and its top step for what the chart picks out. Ink and ground are the
  mode's own text and ground, so the ramp is dark-on-paper in light and paper-on-dark in dark. They
  move with the mode and the theme, so they are read again when <html> changes.
*/

const STEPS = [0.16, 0.36, 0.24, 0.46]

const channels = (color: string) => (color.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number)

const mix = (ink: number[], ground: number[], amount: number) => {
  const [r, g, b] = ink.map((value, index) => Math.round((value * amount) + (ground[index] * (1 - amount))))
  return `rgb(${r}, ${g}, ${b})`
}

export const useInkRamp = () => {
  const probes = useRef<HTMLSpanElement>(null)
  const [colors, setColors] = useState<{ ramp: string[], ink: string | null, top: string | null }>({ ramp: [], ink: null, top: null })

  useEffect(() => {
    const read = () => {
      const root = probes.current
      if (!root) {
        return
      }
      const [ground, ink] = [...root.children].map((child) => channels(getComputedStyle(child).color))
      if (ground.length < 3 || ink.length < 3) {
        return
      }
      const next = { ramp: STEPS.map((amount) => mix(ink, ground, amount)), ink: mix(ink, ground, 1), top: mix(ink, ground, Math.max(...STEPS)) }
      setColors((was) => (was.ink === next.ink && was.ramp.join() === next.ramp.join() ? was : next))
    }

    read()
    const observer = new MutationObserver(read)
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-mode', 'data-theme', 'style', 'class'] })
    return () => observer.disconnect()
  }, [])

  const probe = (
    <span ref={probes} aria-hidden="true" className="hidden">
      <span className="text-ground" />
      <span className="text-text" />
    </span>
  )

  return { ...colors, probe }
}
