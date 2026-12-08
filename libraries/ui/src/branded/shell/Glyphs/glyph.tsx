import { forwardRef } from 'react'
import type { Glyph } from '@cardinalapps/branding/icon'

type Paths = { regular: string, light: string }

/*
  A glyph drawn from one of Phosphor's paths per weight, so the brand's `Icon` sizes and weights it
  like one of its own.
*/
export const glyph = (name: string, paths: Paths): Glyph => {
  const Drawn = forwardRef<SVGSVGElement, Parameters<Glyph>[0]>(({ weight, size, color, mirrored, alt, ...props }, ref) => (
    <svg
      ref={ref}
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 256 256"
      width={size}
      height={size}
      fill={color ?? 'currentColor'}
      transform={mirrored ? 'scale(-1, 1)' : undefined}
      {...props}
    >
      {alt && <title>{alt}</title>}
      <path d={weight === 'light' ? paths.light : paths.regular} />
    </svg>
  ))

  Drawn.displayName = name

  return Drawn as Glyph
}
