import { SERIF_WIDTHS } from './serifWidths'

export type PosterShape = 'portrait' | 'landscape'

/*
  The Title Card's six faces, warm to cool, mixed from the brand's own hues into its ground so each
  brand keeps its own. They're static class strings so Tailwind sees them.
*/
export const TITLE_CARD_FACES = [
  'from-[color-mix(in_oklab,var(--cb-color-accent)_34%,var(--cb-color-ground-low))] to-[color-mix(in_oklab,var(--cb-color-accent)_6%,var(--cb-color-ground-low))]',
  'from-[color-mix(in_oklab,var(--cb-color-accent-amber)_26%,var(--cb-color-ground-low))] to-[color-mix(in_oklab,var(--cb-color-accent-amber)_5%,var(--cb-color-ground-low))]',
  'from-[color-mix(in_oklab,var(--cb-color-data-category-3)_24%,var(--cb-color-ground-low))] to-[color-mix(in_oklab,var(--cb-color-data-category-3)_5%,var(--cb-color-ground-low))]',
  'from-[color-mix(in_oklab,color-mix(in_oklab,var(--cb-color-accent)_55%,var(--cb-color-data-category-4))_30%,var(--cb-color-ground-low))] to-[color-mix(in_oklab,color-mix(in_oklab,var(--cb-color-accent)_55%,var(--cb-color-data-category-4))_6%,var(--cb-color-ground-low))]',
  'from-[color-mix(in_oklab,color-mix(in_oklab,var(--cb-color-accent-amber)_50%,var(--cb-color-data-category-3))_24%,var(--cb-color-ground-low))] to-[color-mix(in_oklab,color-mix(in_oklab,var(--cb-color-accent-amber)_50%,var(--cb-color-data-category-3))_5%,var(--cb-color-ground-low))]',
  'from-[color-mix(in_oklab,var(--cb-color-data-category-4)_30%,var(--cb-color-ground-low))] to-[color-mix(in_oklab,var(--cb-color-data-category-4)_6%,var(--cb-color-ground-low))]',
] as const

// A stable face per title (h = h × 31 + c, unsigned 32-bit), so a movie always wears the same card.
export const paletteIndexFor = (key: string) => {
  let h = 0
  for (let i = 0; i < key.length; i++) {
    h = (h * 31 + key.charCodeAt(i)) >>> 0
  }

  return h % TITLE_CARD_FACES.length
}

const wordEm = (word: string) => [...word].reduce((em, ch) => em + (SERIF_WIDTHS[ch] ?? 0.6), 0)

/*
  The largest title size, as a fraction of the card's width, at which the widest word still fits
  the text column, so a title never breaks mid-word. The 4% spare covers rounding in line breaking.
*/
export const fitTitle = (title: string, column: number, max: number, min: number) => {
  const widest = title.split(/\s+/).reduce((em, word) => Math.max(em, wordEm(word)), 0.6)

  return Math.max(min, Math.min(max, column / (widest * 1.04)))
}

type Steps = readonly (readonly [number, string])[]

/*
  The sizes a title can take, in hundredths of the card's width (cqi), largest first. A title takes
  the largest step that fits. The card sizes are the TV's: portrait 32 of 240 down to 20, landscape
  34 of 400 down to 20; `large` is the detail pages' 48 and 52.
*/
const STEPS: Record<PosterShape, Record<'card' | 'large', Steps>> = {
  portrait: {
    card: [[13.3, 'text-[13.3cqi]'], [12, 'text-[12cqi]'], [11, 'text-[11cqi]'], [10, 'text-[10cqi]'], [9, 'text-[9cqi]'], [8.3, 'text-[8.3cqi]']],
    large: [[20, 'text-[20cqi]'], [17, 'text-[17cqi]'], [14.5, 'text-[14.5cqi]'], [12.5, 'text-[12.5cqi]'], [10.5, 'text-[10.5cqi]'], [8.3, 'text-[8.3cqi]']],
  },
  landscape: {
    card: [[8.5, 'text-[8.5cqi]'], [7.5, 'text-[7.5cqi]'], [6.5, 'text-[6.5cqi]'], [5.75, 'text-[5.75cqi]'], [5, 'text-[5cqi]']],
    large: [[13, 'text-[13cqi]'], [11, 'text-[11cqi]'], [9.5, 'text-[9.5cqi]'], [8, 'text-[8cqi]'], [6.5, 'text-[6.5cqi]'], [5, 'text-[5cqi]']],
  },
}

// The text column, in cqi: the card less its padding (22 a side portrait, 28 landscape).
const COLUMN: Record<PosterShape, number> = { portrait: 100 * (1 - 44 / 240), landscape: 100 * (1 - 56 / 400) }

export const titleSizeClass = (title: string, shape: PosterShape, size: 'card' | 'large' = 'card') => {
  const steps = STEPS[shape][size]
  const fit = fitTitle(title, COLUMN[shape], steps[0][0], steps[steps.length - 1][0])

  return (steps.find(([cqi]) => cqi <= fit + 0.001) ?? steps[steps.length - 1])[1]
}
