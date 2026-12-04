/*
  Class strings the branded app shell and its pages share, so a page's edges and focus agree with the
  shell's. Compose them with the brand's names; they're plain strings so Tailwind sees them.
*/

// The page's side margins: the TV's 96 safe area, narrowed for smaller screens.
export const gutter = 'px-s md:px-m 2xl:px-xl'

/*
  The app header floats over the top of the page, so the page starts below it: at the TV's 170 at
  1920. A page whose art runs up under the header (a detail page's backdrop) undoes it with `underHeader`.
*/
export const pageTop = 'pt-[5.5rem] md:pt-[8.5rem] 2xl:pt-[10.625rem]'
export const underHeader = '-mt-[5.5rem] md:-mt-[8.5rem] 2xl:-mt-[10.625rem]'

// For a rail that scrolls edge to edge inside the gutter, and snaps its first item to the gutter's edge.
export const bleed = '-mx-s px-s scroll-px-s md:-mx-m md:px-m md:scroll-px-m 2xl:-mx-xl 2xl:px-xl 2xl:scroll-px-xl'

// The brand's keyboard focus outline.
export const focusRing = 'outline-none focus-visible:outline-solid focus-visible:outline-(length:--cb-interaction-focus-width) focus-visible:outline-offset-(length:--cb-interaction-focus-offset) focus-visible:outline-(color:--cb-interaction-focus-outline)'

/*
  A card's focus, as the TV draws it: the focus colour's ring outside the face with the brand's glow.
  The web keeps the ring and not the TV's 8% growth. Put `group` on the focusable element and this
  on the face.
*/
export const cardFocus = [
  'transition-shadow duration-fast ease-standard motion-reduce:transition-none',
  'group-focus-visible:outline-solid group-focus-visible:outline-3 group-focus-visible:outline-offset-[5px] group-focus-visible:outline-focus group-focus-visible:shadow-glow-focus',
].join(' ')

/*
  The title and heading sizes in the text face. Theater sets `type-title` and `type-heading` in its
  display serif; the TV sets its tabs, shelf captions, card titles and running text in sans.
*/
export const sansTitle = 'font-text text-(length:--cb-type-title-font-size) leading-[1.25]'
export const sansHeading = 'font-text text-(length:--cb-type-heading-font-size) leading-[1.25] font-semibold'

// The scrim that lets text sit on art: from the ground at the bottom to clear.
export const shadeBottom = 'bg-linear-to-t from-ground-low/85 to-transparent'
