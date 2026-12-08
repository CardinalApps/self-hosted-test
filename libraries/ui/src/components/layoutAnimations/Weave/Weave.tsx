import { useEffect, useRef } from 'react'
import clsx from 'clsx'

import { renderWeaveTiles } from './weaveTiles'

import './Weave.css'

/* Mottle sizes in CSS pixels; they share no factor with each other or with the weave tile */
const MOTTLE_SIZES = [1301, 1733]

type WeaveProps = {
  /* CSS pixels from one thread to the next */
  pitch?: number,
  /* Threads across one weave tile */
  threads?: number,
  className?: string,
}

/**
 * The texture of a primed painter's canvas, laid over whatever sits beneath it: the hollows between the
 * threads darken it and the tops of the threads catch the light, so whatever is under it looks painted onto
 * the canvas rather than printed over it. Strength is set with the `--weave-shade` and `--weave-sheen`
 * custom properties, and stacking with `--weave-z`: the layers blend only with what shares their stacking
 * context, so the wrapper deliberately never forms one.
 *
 * The tiles are drawn once on the GPU and handed to CSS as backgrounds, so scrolling costs nothing. Without
 * WebGL the layer stays empty.
 */
const Weave = ({ pitch = 4, threads = 256, className }: WeaveProps) => {
  const shadeRef = useRef<HTMLDivElement>(null)
  const sheenRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const shade = shadeRef.current
    const sheen = sheenRef.current
    if (!shade || !sheen) return
    let urls: string[] = []
    let cancelled = false
    const draw = () => renderWeaveTiles({ threads, pitch, scale: Math.min(2, devicePixelRatio) })
      .then((tiles) => {
        urls = [tiles.shade, tiles.sheen, tiles.mottle]
        if (cancelled) return urls.forEach((u) => URL.revokeObjectURL(u))
        const weaveSize = `${tiles.size}px ${tiles.size}px`
        shade.style.backgroundImage = [tiles.shade, ...MOTTLE_SIZES.map(() => tiles.mottle)].map((u) => `url(${u})`).join(', ')
        shade.style.backgroundSize = [weaveSize, ...MOTTLE_SIZES.map((s) => `${s}px ${s}px`)].join(', ')
        sheen.style.backgroundImage = `url(${tiles.sheen})`
        sheen.style.backgroundSize = weaveSize
        shade.style.visibility = 'visible'
        sheen.style.visibility = 'visible'
      })
      .catch(() => {})
    /* The texture is never the first thing on screen, so it waits until the page has finished starting up */
    const idle = 'requestIdleCallback' in window
    const handle = idle ? window.requestIdleCallback(draw, { timeout: 2000 }) : window.setTimeout(draw, 200)
    return () => {
      cancelled = true
      if (idle) window.cancelIdleCallback(handle)
      else window.clearTimeout(handle)
      urls.forEach((u) => URL.revokeObjectURL(u))
    }
  }, [pitch, threads])

  return (
    <div className={clsx('weave', className)} aria-hidden="true">
      <div ref={shadeRef} className="weave-shade" />
      <div ref={sheenRef} className="weave-sheen" />
    </div>
  )
}

export default Weave
