import { CardinalApp } from '../env/cardinal'

/** How many blotches an app-branded gradient is built from. */
export const APP_ICON_COLOR_COUNT = 3

// A sample has to be over-collected, because most of what a mark is made of gets thrown away below
export const APP_ICON_SAMPLE_COUNT = APP_ICON_COLOR_COUNT * 3

const MIN_SATURATION = 0.3
const MIN_LIGHTNESS = 0.12
const MAX_LIGHTNESS = 0.86

/*
  Read off the app glyphs in BrandLogo's icons.tsx — the purple of the music note, the cyan of the
  camera, and so on. The shared birb is deliberately left out: it is the same red in all four marks,
  so including it would collapse every app's background toward the same wash.

  These stand in whenever the icon cannot be rasterized and read back: server rendering, jsdom, a
  browser that will not hand back the canvas, or a mark that has not been drawn yet.
*/
export const APP_ICON_PALETTES: Record<CardinalApp, string[]> = {
  [CardinalApp.MUSIC]: ['#a145f1', '#8840c8', '#ad65eb'],
  [CardinalApp.PHOTOS]: ['#24c5ff', '#069ed4', '#1e7a9b'],
  [CardinalApp.CINEMA]: ['#db525e', '#9d5359', '#918291'],
  [CardinalApp.ADMIN]: ['#91cee9', '#79c1e0', '#6db5d5'],
}

/** Last resort for an app the palette map has not been extended for. */
export const DEFAULT_APP_ICON_PALETTE = APP_ICON_PALETTES[CardinalApp.MUSIC]

export function appIconPalette(app: CardinalApp): string[] {
  return APP_ICON_PALETTES[app] ?? DEFAULT_APP_ICON_PALETTE
}

/**
 * Narrows a raw sample down to `count` colors worth tinting a background with, topping the list back
 * up from `fallback` when the mark did not yield enough.
 *
 * Most of a brand mark is plate. Cardinal's app icons are a colored glyph on a white rounded square,
 * so a plain sample comes back mostly white and near-black, and a background built from it is grey
 * — the one result that carries no identity at all. What is left after the achromatic clusters go
 * is the color the mark is actually recognized by.
 */
export function pickChromatic(colors: string[], count: number, fallback: string[]): string[] {
  const kept = colors.filter(isChromatic).slice(0, count)
  return [...kept, ...fallback].slice(0, count)
}

function isChromatic(hex: string): boolean {
  const hsl = hexToHsl(hex)
  if (!hsl) return false
  const [, s, l] = hsl
  return s >= MIN_SATURATION && l >= MIN_LIGHTNESS && l <= MAX_LIGHTNESS
}

function hexToHsl(hex: string): [number, number, number] | null {
  const raw = hex.replace('#', '')
  if (!/^[0-9a-fA-F]{6}$/.test(raw)) return null

  const r = parseInt(raw.slice(0, 2), 16) / 255
  const g = parseInt(raw.slice(2, 4), 16) / 255
  const b = parseInt(raw.slice(4, 6), 16) / 255
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const l = (max + min) / 2

  if (max === min) return [0, 0, l]

  const d = max - min
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
  let h = 0
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0)
  else if (max === g) h = (b - r) / d + 2
  else h = (r - g) / d + 4

  return [h * 60, s, l]
}
