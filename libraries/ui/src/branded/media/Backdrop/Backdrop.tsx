import { useState } from 'react'
import type { ReactNode } from 'react'

import { gutter, underHeader } from '../../shell/Layout'

export type BackdropProps = {
  // `glow`, the app's ground lit from the top right; `dim`, the quieter one behind errors and the crash screen.
  tone?: 'glow' | 'dim',
  // Pinned to the viewport rather than its parent, so it stays put as the page scrolls.
  fixed?: boolean,
  className?: string,
}

/*
  What the app stands on: the ground, with the brand's glow from the top right. Fills its nearest
  positioned parent, behind everything in it.
*/
export const Backdrop = ({ tone = 'glow', fixed = false, className }: BackdropProps) => (
  <div
    aria-hidden="true"
    data-slot="backdrop"
    data-tone={tone}
    className={`pointer-events-none ${fixed ? 'fixed' : 'absolute'} inset-0 -z-10 bg-linear-to-b from-ground to-ground-low ${className ?? ''}`}
  >
    <div className={`absolute inset-0 bg-[radial-gradient(ellipse_70%_60%_at_85%_0%,color-mix(in_oklab,var(--cb-color-glow)_var(--glow-strength),transparent),transparent_70%)] ${tone === 'dim' ? '[--glow-strength:12%]' : '[--glow-strength:26%]'}`} />
  </div>
)

export type HeroProps = {
  // The backdrop art URL. Without it, or when it fails, the hero is the brand's glow.
  art?: string | null,
  // What goes over the art, at its bottom-start corner: the title, its facts and actions.
  children?: ReactNode,
  // `page`, a detail page's backdrop, which runs up under the app's header; `shelf`, Watch Now's, which sits in the page.
  placement?: 'page' | 'shelf',
  'data-testid'?: string,
}

/*
  Art across the full width with a scrim that fades it into the ground at the bottom and the start,
  so text over it reads. On a phone the art keeps its 16:9 and the text goes under it.
*/
export const Hero = ({ art, children, placement = 'page', 'data-testid': testId = 'backdrop' }: HeroProps) => {
  const [failed, setFailed] = useState<string | null>(null)
  const [loaded, setLoaded] = useState<string | null>(null)
  const hasArt = Boolean(art) && failed !== art

  return (
    <section
      data-slot="hero"
      data-testid={testId}
      className={`relative isolate flex flex-col justify-end ${placement === 'page' ? `${underHeader} min-h-[min(100vh,56.25vw)]` : 'min-h-[min(70vh,48vw)]'} max-md:min-h-0`}
    >
      <div className="relative -z-10 aspect-media-wide w-full overflow-hidden md:absolute md:inset-0 md:aspect-auto">
        {hasArt && art
          ? (
            <img
              src={art}
              alt=""
              decoding="async"
              onLoad={() => setLoaded(art)}
              onError={() => setFailed(art)}
              className={`absolute inset-0 size-full object-cover object-top transition-opacity duration-slow ease-standard motion-reduce:transition-none ${loaded === art ? 'opacity-100' : 'opacity-0'}`}
            />
          )
          : <Backdrop />}
        <div aria-hidden="true" className="absolute inset-0 bg-linear-to-t from-ground from-0% via-ground/40 via-40% to-transparent to-75%" />
        <div aria-hidden="true" className="absolute inset-0 hidden bg-linear-to-r from-ground/85 via-ground/30 via-45% to-transparent to-70% md:block rtl:bg-linear-to-l" />
        <div aria-hidden="true" className="absolute inset-x-0 top-0 h-1/4 bg-linear-to-b from-ground/60 to-transparent" />
      </div>
      {children && <div className={`relative flex flex-col gap-s pb-m max-md:-mt-l md:max-w-[min(60%,56rem)] md:pb-xl ${gutter}`}>{children}</div>}
    </section>
  )
}
