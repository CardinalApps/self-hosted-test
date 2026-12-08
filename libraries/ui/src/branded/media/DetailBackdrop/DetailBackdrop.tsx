import { useState } from 'react'

import { enterFade } from '../../shell/Motion'
import { Backdrop } from '../Backdrop'
import { paletteIndexFor, TITLE_CARD_FACES } from '../PosterCard/titleCard'

export type DetailBackdropProps = {
  // The backdrop art URL. Until it loads, or when it fails, the title's own colours wash the page.
  art?: string | null,
  // Whose colours the wash wears: the title, or for an episode its show's.
  paletteKey: string,
  'data-testid'?: string,
}

const fade = 'transition-opacity duration-slow ease-standard motion-reduce:transition-none'

/*
  A title page's backdrop, as the TV draws it: the title's Title Card colours washed from the top
  start over the brand's glow, then the art fading in under a night shade, with the ground drawn in
  from the start and the bottom so the text over it reads. It fills the window behind the page,
  header included; on a phone it's a 16:9 band across the top.
*/
export const DetailBackdrop = ({ art, paletteKey, 'data-testid': testId = 'backdrop' }: DetailBackdropProps) => {
  const [failed, setFailed] = useState<string | null>(null)
  const [loaded, setLoaded] = useState<string | null>(null)
  const hasArt = Boolean(art) && failed !== art
  const showing = hasArt && loaded === art

  return (
    <div
      aria-hidden="true"
      data-slot="detail-backdrop"
      data-testid={testId}
      data-art={showing ? 'loaded' : 'wash'}
      className={`pointer-events-none absolute inset-x-0 top-0 -z-10 aspect-media-wide overflow-hidden md:fixed md:inset-0 md:aspect-auto ${enterFade}`}
    >
      <Backdrop />
      <div
        className={`absolute inset-0 bg-linear-to-b ${TITLE_CARD_FACES[paletteIndexFor(paletteKey)]} [mask-image:linear-gradient(to_bottom_right,black,transparent_75%)] rtl:[mask-image:linear-gradient(to_bottom_left,black,transparent_75%)] ${fade} ${showing ? 'opacity-0' : 'opacity-100'}`}
      />
      {hasArt && art && (
        <img
          src={art}
          alt=""
          decoding="async"
          onLoad={() => setLoaded(art)}
          onError={() => setFailed(art)}
          className={`absolute inset-0 size-full object-cover object-top ${fade} ${showing ? 'opacity-100' : 'opacity-0'}`}
        />
      )}
      <div className={`absolute inset-0 ${fade} ${showing ? 'opacity-100' : 'opacity-0'}`}>
        <div className="absolute inset-0 bg-ground/40" />
        <div className="absolute inset-0 hidden bg-linear-to-r from-ground/92 to-transparent to-88% md:block rtl:bg-linear-to-l" />
        <div className="absolute inset-0 bg-linear-to-b from-transparent from-42% to-ground" />
      </div>
      <div className="absolute inset-x-0 bottom-0 h-1/2 bg-linear-to-b from-transparent to-ground md:hidden" />
    </div>
  )
}
