import type { CSSProperties, ReactNode } from 'react'

// A colour the artwork gave, as `useCoverColors` returns it: a CSS colour string, or nothing yet.
export type ArtworkTint = string | null | undefined

const HEX = /^#[0-9a-f]{3,8}$/i
const RGB = /^rgba?\([\d\s.,%/]+\)$/i

// Only a plain colour reaches the custom property, never an arbitrary string.
export const safeColor = (color: ArtworkTint) => (color && (HEX.test(color) || RGB.test(color)) ? color : null)

export type ArtworkColorProps = {
  color: ArtworkTint,
  className?: string,
  children?: ReactNode,
  'data-testid'?: string,
}

/**
 * Hands a colour taken from artwork to the elements inside it as `--artwork`, for the brand's
 * utilities to use: `bg-(--artwork)`, `from-(--artwork)/20`, `[color:var(--artwork)]`. Without a
 * colour the property is unset, so give each use a fallback (`var(--artwork,transparent)`).
 *
 * This is the one place branded code writes a style prop: a colour read from an image at runtime
 * is data, not a token, and there is no class for it. Everything that shows artwork colour goes
 * through here rather than its own inline style.
 */
export const ArtworkColor = ({ color, className, children, 'data-testid': testId }: ArtworkColorProps) => {
  const safe = safeColor(color)

  return (
    <div
      data-slot="artwork-color"
      data-testid={testId}
      className={className}
      // eslint-disable-next-line no-restricted-syntax -- the artwork's colour is runtime data, not a token
      style={{ '--artwork': safe ?? undefined } as CSSProperties}
    >
      {children}
    </div>
  )
}

const channels = (color: string): [number, number, number] | null => {
  const hex = color.match(/^#([0-9a-f]{3}|[0-9a-f]{6})([0-9a-f]{2})?$/i)?.[1]
  if (hex) {
    const full = hex.length === 3 ? [...hex].map((digit) => digit + digit).join('') : hex
    return [0, 2, 4].map((at) => parseInt(full.slice(at, at + 2), 16)) as [number, number, number]
  }
  const rgb = color.match(/^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/i)
  return rgb ? [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])] : null
}

const hue = ([r, g, b]: [number, number, number]) => {
  const max = Math.max(r, g, b)
  const span = max - Math.min(r, g, b)
  if (!span) {
    return 0
  }
  if (max === r) {
    return (60 * (((g - b) / span) + 6)) % 360
  }
  return max === g ? 60 * (((b - r) / span) + 2) : 60 * (((r - g) / span) + 4)
}

const hslHex = (h: number, s: number, l: number) => {
  const k = (n: number) => (n + (h / 30)) % 12
  const a = s * Math.min(l, 1 - l)
  const f = (n: number) => l - (a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1)))
  return `#${[0, 8, 4].map((n) => Math.round(f(n) * 255).toString(16).padStart(2, '0')).join('')}`
}

// Below this chroma (0 to 1) a colour reads as grey: the artwork is black and white, and gets no wash.
const MONOCHROME = 0.12

/**
 * The one colour a wash is drawn in: the most colourful of the artwork's, at a steady saturation
 * and lightness, so a dull sample still reads as its hue rather than a grey, and every cover's wash
 * sits at the same quiet strength. A monochrome cover gives none.
 */
export const washTint = (colors: ArtworkTint | readonly ArtworkTint[]) => {
  const picked = (Array.isArray(colors) ? colors : [colors])
    .map((color) => (safeColor(color) ? channels(color as string) : null))
    .filter((rgb): rgb is [number, number, number] => !!rgb)
    .map((rgb) => ({ rgb, chroma: (Math.max(...rgb) - Math.min(...rgb)) / 255 }))
    .sort((a, b) => b.chroma - a.chroma)[0]

  if (!picked || picked.chroma < MONOCHROME) {
    return null
  }
  return hslHex(hue(picked.rgb), Math.min(Math.max(picked.chroma * 1.4, 0.5), 0.8), 0.55)
}

export type ArtworkWashProps = {
  // The artwork's colours, as `useCoverColors` gives them; the wash takes the most colourful.
  color: ArtworkTint | readonly ArtworkTint[],
  className?: string,
}

/*
  The quiet glow behind a hero (an artist's, a release's): the artwork's hue, strongest behind the
  hero and gone into the ground before it reaches any edge of its box, so no boundary shows against
  the sidebar or the header, whatever clips it. Shown only while glass is on. Put it first in a positioned (`relative isolate`) hero.
*/
export const ArtworkWash = ({ color, className }: ArtworkWashProps) => {
  const tint = washTint(color)

  if (!tint) {
    return null
  }

  return (
    <ArtworkColor
      color={tint}
      data-testid="artwork-wash"
      className={[
        'pointer-events-none absolute inset-x-0 top-0 -z-10 hidden h-[min(100dvh,52rem)] glass:block',
        '[--wash-x:50%] md:[--wash-x:38%]',
        'bg-[radial-gradient(closest-side_at_var(--wash-x)_34%,color-mix(in_oklab,var(--artwork)_26%,transparent),color-mix(in_oklab,var(--artwork)_17%,transparent)_28%,color-mix(in_oklab,var(--artwork)_8%,transparent)_55%,color-mix(in_oklab,var(--artwork)_2%,transparent)_80%,transparent)]',
        className ?? '',
      ].join(' ')}
    />
  )
}
