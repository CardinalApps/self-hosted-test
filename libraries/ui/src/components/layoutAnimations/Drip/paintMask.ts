import type { DripWorld, PaintMask } from './dripRoutes'

/* Mask pixels per CSS pixel: plenty to find the top of a headline's letters */
const MASK_SCALE = 0.5

/* The hero's rectangle in root coordinates, which the paint's colours are mapped from */
export interface HeroRect {
  x: number
  y: number
  w: number
  h: number
}

export interface PaintLayout {
  world: DripWorld
  hero: HeroRect
  /* Height of the root, so the canvas never slides past its bottom */
  height: number
}

/* Reads the page the paint runs down. Inside the root, `data-paint-source` marks the element whose bottom
   edge the paint pours over, `data-paint-ledge` marks text whose letters catch it, and `data-paint-floor`
   marks where it ends up pooling. */
export function measurePaintLayout(root: HTMLElement): PaintLayout | null {
  const source = root.querySelector<HTMLElement>('[data-paint-source]')
  if (!source) return null
  const rootRect = root.getBoundingClientRect()
  const sourceRect = source.getBoundingClientRect()
  const floor = root.querySelector<HTMLElement>('[data-paint-floor]')
  const floorRect = floor?.getBoundingClientRect()
  const width = rootRect.width
  const height = rootRect.height

  const hero = {
    x: sourceRect.left - rootRect.left,
    y: sourceRect.top - rootRect.top,
    w: Math.max(1, sourceRect.width),
    h: Math.max(1, sourceRect.height),
  }
  return {
    world: {
      width,
      sourceY: hero.y + hero.h,
      floorY: floorRect ? floorRect.top - rootRect.top : height,
      mask: drawMask(root, rootRect),
    },
    hero,
    height,
  }
}

/* Draws every ledge's words into an offscreen canvas in their own font at their laid-out positions, so
   the paint lands on the real shapes of the letters rather than on their boxes */
function drawMask(root: HTMLElement, rootRect: DOMRect): PaintMask | null {
  const w = Math.max(1, Math.ceil(rootRect.width * MASK_SCALE))
  const h = Math.max(1, Math.ceil(rootRect.height * MASK_SCALE))
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return null
  ctx.scale(MASK_SCALE, MASK_SCALE)
  ctx.fillStyle = '#000'
  ctx.textBaseline = 'alphabetic'

  const range = document.createRange()
  for (const ledge of root.querySelectorAll<HTMLElement>('[data-paint-ledge]')) {
    const walker = document.createTreeWalker(ledge, NodeFilter.SHOW_TEXT)
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const parent = node.parentElement
      const text = node.textContent ?? ''
      if (!parent || !text.trim()) continue
      const style = getComputedStyle(parent)
      if (style.visibility === 'hidden') continue
      ctx.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`
      if ('letterSpacing' in ctx) {
        ctx.letterSpacing = style.letterSpacing === 'normal' ? '0px' : style.letterSpacing
      }

      for (const match of text.matchAll(/\S+/g)) {
        const index = match.index ?? 0
        range.setStart(node, index)
        range.setEnd(node, index + match[0].length)
        const rect = range.getClientRects()[0]
        if (!rect || rect.width === 0) continue
        const word = transformText(match[0], style.textTransform)
        const metrics = ctx.measureText(word)
        if (metrics.width === 0) continue
        /* a range's box spans the font's ascent above the baseline, and the drawn word is stretched to the
           laid-out width so small metric differences never shift a letter */
        ctx.save()
        ctx.translate(rect.left - rootRect.left, rect.top - rootRect.top + metrics.fontBoundingBoxAscent)
        ctx.scale(rect.width / metrics.width, 1)
        ctx.fillText(word, 0, 0)
        ctx.restore()
      }
    }
  }
  range.detach()

  const pixels = ctx.getImageData(0, 0, w, h).data
  const solid = new Uint8Array(w * h)
  for (let i = 0; i < solid.length; i++) solid[i] = pixels[i * 4 + 3] > 100 ? 1 : 0
  return { w, h, scale: MASK_SCALE, solid }
}

function transformText(word: string, transform: string): string {
  if (transform === 'uppercase') return word.toUpperCase()
  if (transform === 'lowercase') return word.toLowerCase()
  if (transform === 'capitalize') return word.charAt(0).toUpperCase() + word.slice(1)
  return word
}
