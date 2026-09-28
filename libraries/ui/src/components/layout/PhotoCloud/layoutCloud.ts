const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5))

// A small seeded generator, so the cloud lands the same way on every visit
const seeded = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296
  return seed / 4294967296
}

export type CloudRect = { x: number, y: number, w: number, h: number, stack?: number }

// Area two frames share
const sharedArea = (a: CloudRect, b: CloudRect) => {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)
  return w > 0 && h > 0 ? w * h : 0
}

// Largest share of the smaller frame's area that any two frames cover of each other
const worstOverlap = (rects: CloudRect[]) => {
  let worst = 0
  for (let i = 0; i < rects.length; i++) {
    for (let j = i + 1; j < rects.length; j++) {
      const a = rects[i]
      const b = rects[j]
      worst = Math.max(worst, sharedArea(a, b) / Math.min(a.w * a.h, b.w * b.h))
    }
  }
  return worst
}

/* Spreads the frames apart along one axis until the outermost ones reach the box's margins, so a
   few frames still span the whole box. It only ever widens the gaps, so overlaps can only shrink */
const stretch = (rects: CloudRect[], pos: 'x' | 'y', size: 'w' | 'h', extent: number, margin: number) => {
  const first = rects.reduce((a, r) => (r[pos] < a[pos] ? r : a))
  const last = rects.reduce((a, r) => (r[pos] + r[size] > a[pos] + a[size] ? r : a))
  const from = first[pos] + first[size] / 2
  const to = last[pos] + last[size] / 2
  if (to - from < 1) {
    return
  }
  const wantFrom = margin + first[size] / 2
  const wantTo = extent - margin - last[size] / 2
  const scale = (wantTo - wantFrom) / (to - from)
  if (scale <= 1) {
    return
  }
  for (const r of rects) {
    const centre = r[pos] + r[size] / 2
    r[pos] = wantFrom + (centre - from) * scale - r[size] / 2
  }
}

/* Scatters the frames evenly over an ellipse filling the box (a sunflower spiral, so any count
   spreads out to the edges), then nudges apart any pair overlapping more than allowed */
const scatter = (
  sizes: { w: number, h: number }[],
  width: number,
  height: number,
  margin: number,
  maxOverlap: number,
  rand: () => number,
) => {
  const n = sizes.length
  const avgW = sizes.reduce((s, r) => s + r.w, 0) / n
  const avgH = sizes.reduce((s, r) => s + r.h, 0) / n
  const ax = Math.max(0, width / 2 - margin - avgW / 2)
  const ay = Math.max(0, height / 2 - margin - avgH / 2)
  const turn = rand() * Math.PI * 2
  const rects: CloudRect[] = sizes.map((s, k) => {
    const r = k === 0 ? 0 : Math.sqrt((k + 0.5) / n)
    const angle = turn + k * GOLDEN_ANGLE
    const jitter = k === 0 ? 0 : 0.06
    const cx = width / 2 + (r * Math.cos(angle) + (rand() - 0.5) * jitter) * ax
    const cy = height / 2 + (r * Math.sin(angle) + (rand() - 0.5) * jitter) * ay
    return { x: cx - s.w / 2, y: cy - s.h / 2, w: s.w, h: s.h }
  })

  const clamp = (r: CloudRect) => {
    r.x = Math.min(Math.max(r.x, margin), width - margin - r.w)
    r.y = Math.min(Math.max(r.y, margin), height - margin - r.h)
  }
  rects.forEach(clamp)

  for (let pass = 0; pass < 240; pass++) {
    let moved = false
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const a = rects[i]
        const b = rects[j]
        const allowed = maxOverlap * Math.min(a.w * a.h, b.w * b.h)
        const shared = sharedArea(a, b)
        if (shared <= allowed) {
          continue
        }
        moved = true
        const penX = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)
        const penY = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)
        const dirX = Math.sign(b.x + b.w / 2 - (a.x + a.w / 2)) || 1
        const dirY = Math.sign(b.y + b.h / 2 - (a.y + a.h / 2)) || 1
        const step = 0.5 * (1 - allowed / shared) + 0.02
        if (penX / width < penY / height) {
          a.x -= dirX * penX * step
          b.x += dirX * penX * step
        } else {
          a.y -= dirY * penY * step
          b.y += dirY * penY * step
        }
        clamp(a)
        clamp(b)
      }
    }
    if (!moved) {
      break
    }
  }
  stretch(rects, 'x', 'w', width, margin)
  stretch(rects, 'y', 'h', height, margin)
  rects.forEach(clamp)
  return rects
}

/* Lays `count` frames out as a loose cloud spread across width x height: the first frame is the
   largest and sits in the middle, the rest vary in size and scatter evenly out to the edges with
   only slight overlaps. Sizes start from a fill target and shrink until everything fits, so any
   count works. frameHeight turns a frame's outer width into its outer height.
   Returns rects in the original order, each with its place in the stack: larger frames sit higher */
export function layoutCloud(count: number, width: number, height: number, {
  frameHeight = (w: number) => w * (9 / 16),
  fill = 0.45,
  maxOverlap = 0.08,
  margin = 12,
  seed = 11,
}: {
  frameHeight?: (outerWidth: number) => number,
  fill?: number,
  maxOverlap?: number,
  margin?: number,
  seed?: number,
} = {}): CloudRect[] {
  if (!count || width <= 0 || height <= 0) {
    return []
  }
  const maxWidth = width * (width < 600 ? 0.7 : 0.5)
  const baseRand = seeded(seed)
  const weights = Array.from({ length: count }, (_, i) => (i === 0 ? 1.4 : 0.7 + baseRand() * 0.55))
  const weightArea = weights.reduce((sum, w) => sum + w * frameHeight(w * 100) / 100, 0)
  let scale = Math.sqrt((fill * width * height) / weightArea)

  for (let attempt = 0; attempt < 60; attempt++) {
    const sizes = weights.map((w) => {
      const outer = Math.min(maxWidth, Math.max(60, scale * w))
      return { w: outer, h: frameHeight(outer) }
    })
    const rects = scatter(sizes, width, height, margin, maxOverlap, seeded(seed))
    if (worstOverlap(rects) <= maxOverlap + 0.02) {
      const byArea = rects.map((r, i) => i).sort((a, b) => rects[a].w - rects[b].w)
      byArea.forEach((i, rank) => {
        rects[i].stack = rank
      })
      return rects
    }
    scale *= 0.95
  }
  return []
}
