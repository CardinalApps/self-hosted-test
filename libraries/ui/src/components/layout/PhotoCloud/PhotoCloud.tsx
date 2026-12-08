import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { useSelector } from 'react-redux'
import clsx from 'clsx'

import Icon from '../../typography/Icon'
import Loading from '../Loading'

import { settingsSelectors } from '../../../store/slices/settings'

import { layoutCloud } from './layoutCloud'
import type { CloudRect } from './layoutCloud'

import i18n from './i18n'

import './PhotoCloud.css'

export type PhotoCloudImage = {
  thumb: string,
  full: string,
  title?: string,
  caption?: string,
}

type PhotoCloudProps = {
  images: PhotoCloudImage[],
  /* Picks the arrangement. Keep it fixed per page so adding a picture doesn't reshuffle the rest */
  seed?: number | string,
  /* Fixed height in pixels; by default the cloud takes most of the viewport and grows when crowded */
  height?: number,
  /* Holds the frames still instead of letting them drift */
  still?: boolean,
  className?: string,
}

type Slot = CloudRect & { pad: number, band: number, stack: number }

const ASPECT = 16 / 9
const FILL = 0.6
const MAX_OVERLAP = 0.05
const EXPAND_MS = 550
const HOVER_CLEARANCE = 18
const OPEN_BAND = 64

// Frame border thickness for a frame of the given outer width
const framePadFor = (width: number) => Math.round(Math.min(16, Math.max(7, width * 0.035)))

// Height of the caption band under the picture; narrow frames only fit the title
const bandFor = (width: number) => (width >= 200 ? 50 : 30)

// Outer height of a frame of the given outer width: border, picture, caption band
const frameHeightFor = (width: number) => (width - 2 * framePadFor(width)) / ASPECT + framePadFor(width) + bandFor(width)

// Cloud height: most of the viewport, taller when the frames would otherwise come out too small
export const photoCloudHeightFor = (width: number, count: number, viewportHeight = window.innerHeight) => {
  const base = Math.min(860, Math.max(520, viewportHeight * 0.72))
  const minAverageWidth = width < 600 ? width * 0.55 : Math.min(width * 0.45, 200)
  const needed = (count * minAverageWidth * frameHeightFor(minAverageWidth)) / (FILL * width)
  return Math.round(Math.max(base, needed))
}

// A string seed becomes a stable number, so a page can be seeded by its name
export const photoCloudSeed = (seed: number | string = 11) => {
  if (typeof seed === 'number') {
    return seed
  }
  let h = 7
  for (const ch of seed) {
    h = (h * 31 + ch.charCodeAt(0)) % 2147483647
  }
  return h || 7
}

/* How far each frame steps aside so the hovered one sits clear of it: along whichever axis needs
   the smaller move, never more than half the frame's own size */
const pushesFor = (rects: Slot[], hovered: number | null) => {
  if (hovered == null || !rects[hovered]) {
    return rects.map(() => ({ x: 0, y: 0 }))
  }
  const h = rects[hovered]
  const box = { x: h.x - HOVER_CLEARANCE, y: h.y - HOVER_CLEARANCE, w: h.w + HOVER_CLEARANCE * 2, h: h.h + HOVER_CLEARANCE * 2 }
  return rects.map((r, i) => {
    if (i === hovered) {
      return { x: 0, y: 0 }
    }
    const overlapX = Math.min(box.x + box.w, r.x + r.w) - Math.max(box.x, r.x)
    const overlapY = Math.min(box.y + box.h, r.y + r.h) - Math.max(box.y, r.y)
    if (overlapX <= 0 || overlapY <= 0) {
      return { x: 0, y: 0 }
    }
    const dirX = Math.sign(r.x + r.w / 2 - (h.x + h.w / 2)) || 1
    const dirY = Math.sign(r.y + r.h / 2 - (h.y + h.h / 2)) || 1
    return overlapX < overlapY
      ? { x: dirX * Math.min(overlapX, r.w / 2), y: 0 }
      : { x: 0, y: dirY * Math.min(overlapY, r.h / 2) }
  })
}

// Each frame gets its own slow drift so the cloud never moves in step
const driftFor = (i: number) => {
  const r = (n: number) => (Math.sin((i + 1) * 12.9898 + n * 78.233) * 43758.5453) % 1
  const a = Math.abs(r(1))
  const b = Math.abs(r(2))
  const c = Math.abs(r(3))
  return {
    '--drift-x': `${(3 + a * 4) * (b > 0.5 ? 1 : -1)}px`,
    '--drift-y': `${(3 + b * 4) * (c > 0.5 ? 1 : -1)}px`,
    '--drift-duration': `${9 + c * 7}s`,
    '--drift-delay': `${-a * 16}s`,
  } as CSSProperties
}

/* A loose, gently drifting pile of framed pictures with captions. Hovering a frame lifts it and
   slides its neighbours aside; clicking grows it in place to fill the screen, where the arrow keys
   step through the rest */
const PhotoCloud = ({ images, seed, height, still = false, className }: PhotoCloudProps) => {
  const { lang } = useSelector(settingsSelectors.current)
  const cloudRef = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState<{ width: number, height: number } | null>(null)
  const [stack, setStack] = useState<number[]>([])
  const [hovered, setHovered] = useState<number | null>(null)
  const [expanded, setExpanded] = useState<number | null>(null)
  const [closing, setClosing] = useState<number | null>(null)
  const [jumping, setJumping] = useState(false)
  const [target, setTarget] = useState<(CloudRect & { pad: number }) | null>(null)
  const [loadedFull, setLoadedFull] = useState<Record<number, boolean>>({})
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const scrollAtOpenRef = useRef(0)
  const expandedRef = useRef<number | null>(null)
  expandedRef.current = expanded

  useEffect(() => {
    const el = cloudRef.current
    if (!el) {
      return
    }
    const measure = () => {
      const width = el.clientWidth
      const nextHeight = height ?? photoCloudHeightFor(width, images.length)
      setSize((prev) => (prev?.width === width && prev?.height === nextHeight ? prev : { width, height: nextHeight }))
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [images.length, height])

  const rects = useMemo<Slot[]>(() => {
    if (!size) {
      return []
    }
    return layoutCloud(images.length, size.width, size.height, {
      frameHeight: frameHeightFor,
      fill: FILL,
      maxOverlap: MAX_OVERLAP,
      seed: photoCloudSeed(seed),
    }).map((r) => ({ ...r, stack: r.stack ?? 0, pad: framePadFor(r.w), band: bandFor(r.w) }))
  }, [size, images.length, seed])

  useEffect(() => {
    setStack(rects.map((r) => r.stack))
  }, [rects])

  const pushes = useMemo(() => pushesFor(rects, expanded == null ? hovered : null), [rects, hovered, expanded])

  // Moves a frame to the top of the stack, keeping everyone else's order
  const raise = useCallback((i: number) => {
    setStack((prev) => {
      const top = Math.max(...prev)
      if (prev[i] === top) {
        return prev
      }
      return prev.map((z, j) => (j === i ? top : z > prev[i] ? z - 1 : z))
    })
  }, [])

  // The rect a frame grows into when opened: as large as the viewport allows, centred on it
  const targetFor = useCallback(() => {
    const cloud = cloudRef.current?.getBoundingClientRect()
    if (!cloud) {
      return null
    }
    const margin = Math.min(48, window.innerWidth * 0.04)
    const pad = 16
    const maxImageWidth = window.innerWidth - margin * 2 - pad * 2
    const maxImageHeight = window.innerHeight - margin * 2 - pad - OPEN_BAND
    const imageWidth = Math.min(maxImageWidth, maxImageHeight * ASPECT)
    const w = imageWidth + pad * 2
    const h = imageWidth / ASPECT + pad + OPEN_BAND
    return {
      x: (window.innerWidth - w) / 2 - cloud.left,
      y: (window.innerHeight - h) / 2 - cloud.top,
      w,
      h,
      pad,
    }
  }, [])

  const loadFull = useCallback((i: number) => {
    const img = new Image()
    img.onload = () => setLoadedFull((prev) => ({ ...prev, [i]: true }))
    img.src = images[i].full
  }, [images])

  const open = (i: number) => {
    clearTimeout(closeTimerRef.current)
    setClosing(null)
    raise(i)
    setTarget(targetFor())
    setExpanded(i)
    scrollAtOpenRef.current = window.scrollY
    loadFull(i)
  }

  // The frame keeps its lifted stacking until it has shrunk back into the cloud
  const close = useCallback(() => {
    const current = expandedRef.current
    if (current == null) {
      return
    }
    setExpanded(null)
    setClosing(current)
    clearTimeout(closeTimerRef.current)
    closeTimerRef.current = setTimeout(() => setClosing(null), EXPAND_MS)
  }, [])

  /* Steps to the previous or next picture without animating: that frame takes the open spot at
     once and the one that was open drops straight back into the cloud behind the backdrop */
  const step = useCallback((delta: number) => {
    const current = expandedRef.current
    if (current == null || images.length < 2) {
      return
    }
    const next = (current + delta + images.length) % images.length
    setJumping(true)
    raise(next)
    setExpanded(next)
    loadFull(next)
    requestAnimationFrame(() => requestAnimationFrame(() => setJumping(false)))
  }, [images.length, raise, loadFull])

  useEffect(() => {
    if (expanded == null) {
      return
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        close()
      } else if (e.key === 'ArrowRight') {
        step(1)
      } else if (e.key === 'ArrowLeft') {
        step(-1)
      }
    }
    const onScroll = () => {
      if (Math.abs(window.scrollY - scrollAtOpenRef.current) > 40) {
        close()
      }
    }
    const onResize = () => setTarget(targetFor())
    window.addEventListener('keydown', onKey)
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onResize)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onResize)
    }
  }, [expanded, close, step, targetFor])

  useEffect(() => () => clearTimeout(closeTimerRef.current), [])

  return (
    <div
      ref={cloudRef}
      className={clsx('photo-cloud', jumping && 'jumping', still && 'still', className)}
      style={{ height: size?.height ?? height }}
      onMouseLeave={() => setHovered(null)}
    >
      <div
        className={clsx('photo-cloud-backdrop', expanded != null && 'shown')}
        onClick={close}
        aria-hidden="true"
      />
      {rects.map((rect, i) => {
        const item = images[i]
        const isOpen = expanded === i
        const isLifted = isOpen || closing === i
        const box = isOpen && target ? target : rect
        const pad = isOpen && target ? target.pad : rect.pad
        const push = pushes[i]
        return (
          <div
            key={i}
            className={clsx('photo-cloud-slot', isOpen && 'open', hovered === i && !isLifted && 'hovered')}
            style={{
              left: box.x,
              top: box.y,
              width: box.w,
              height: box.h,
              zIndex: isLifted ? 10002 : 10 + (stack[i] ?? 0),
              transform: isOpen ? 'none' : `translate(${push.x}px, ${push.y}px)`,
              animationDelay: `${i * 70}ms`,
            }}
          >
            <div className="photo-cloud-drift" style={driftFor(i)}>
              <div
                className="photo-cloud-frame"
                onMouseEnter={() => {
                  setHovered(i)
                  raise(i)
                }}
                onMouseLeave={() => setHovered((h) => (h === i ? null : h))}
              >
                <button
                  type="button"
                  className="photo-cloud-face"
                  style={{ padding: pad, paddingBottom: isOpen ? OPEN_BAND : rect.band }}
                  aria-label={item.title}
                  aria-expanded={isOpen}
                  onFocus={() => {
                    setHovered(i)
                    raise(i)
                  }}
                  onBlur={() => setHovered(null)}
                  onClick={() => (isOpen ? close() : open(i))}
                >
                  <span className="photo-cloud-picture">
                    <img src={item.thumb} alt={item.title ?? ''} draggable={false} />
                    {isLifted && loadedFull[i] && (
                      <img src={item.full} alt="" className="photo-cloud-full" draggable={false} />
                    )}
                    {isOpen && !loadedFull[i] && (
                      <Loading className="photo-cloud-loading" size="s" color="#ffffff" />
                    )}
                  </span>
                  <span
                    className={clsx('photo-cloud-caption', !isOpen && rect.band < 50 && 'compact')}
                    style={{ height: isOpen ? OPEN_BAND : rect.band, left: pad, right: pad }}
                  >
                    <strong>{item.title}</strong>
                    <span>{item.caption}</span>
                  </span>
                </button>
                {isOpen && images.length > 1 && (
                  <div className="photo-cloud-nav" style={{ height: OPEN_BAND, right: pad }}>
                    <span className="photo-cloud-counter">{i + 1} / {images.length}</span>
                    <button type="button" aria-label={i18n['previous'][lang]} onClick={() => step(-1)}>
                      <Icon fa="fas fa-long-arrow-alt-left" />
                    </button>
                    <button type="button" aria-label={i18n['next'][lang]} onClick={() => step(1)}>
                      <Icon fa="fas fa-long-arrow-alt-right" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        )
      })}
      <span className="photo-cloud-sr-only" aria-live="polite">
        {expanded != null ? `${images[expanded]?.title ?? ''}. ${i18n['opened'][lang]}` : ''}
      </span>
    </div>
  )
}

export default PhotoCloud
