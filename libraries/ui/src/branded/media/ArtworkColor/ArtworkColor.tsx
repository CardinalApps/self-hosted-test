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

export type ArtworkWashProps = {
  color: ArtworkTint,
  className?: string,
}

/*
  The quiet wash behind a hero (an artist's or a release's): the artwork's colour, faint at the top
  centre and gone into the ground towards every edge, so it never shows a boundary against the
  sections column or the sidebar, and stays a tint rather than a grey panel when the cover is
  monochrome. Shown only while glass is on. Put it first in a positioned (`relative isolate`) hero.
*/
export const ArtworkWash = ({ color, className }: ArtworkWashProps) => (
  <ArtworkColor
    color={color}
    className={[
      'pointer-events-none absolute inset-x-0 top-0 -z-10 hidden h-[min(100dvh,48rem)] glass:block',
      'bg-[radial-gradient(50%_100%_at_50%_0%,color-mix(in_oklab,var(--artwork,transparent)_16%,transparent),color-mix(in_oklab,var(--artwork,transparent)_6%,transparent)_55%,transparent)]',
      className ?? '',
    ].join(' ')}
  />
)
