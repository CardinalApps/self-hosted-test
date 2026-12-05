// The recipes branding's primitives share, so a form primitive here moves upstream as a straight copy:
// there `cn` is `#lib/cn`, which also merges the brand's scales.
export { clsx as cn } from 'clsx'

export const ring =
  'outline-none focus-visible:outline-solid focus-visible:outline-(length:--cb-interaction-focus-width) focus-visible:outline-offset-(length:--cb-interaction-focus-offset) focus-visible:outline-(color:--cb-interaction-focus-outline)'

// For a part whose focusable element is a hidden input inside it, as Base UI's slider thumb is.
export const ringWithin =
  'has-[:focus-visible]:outline-solid has-[:focus-visible]:outline-(length:--cb-interaction-focus-width) has-[:focus-visible]:outline-offset-(length:--cb-interaction-focus-offset) has-[:focus-visible]:outline-(color:--cb-interaction-focus-outline)'

// Square wherever a card is square and round wherever a card is rounded, as branding's tabs are:
// any radius times infinity is wider than half the part, and zero times infinity is still zero.
export const squareOrRound = 'rounded-[calc(infinity*var(--cb-radius-card))]'

// The part reached on a bar: the accent, which Theater runs to amber across the part's own width, as
// its television app's progress and seek fills do.
export const fill = 'bg-primary theater:bg-linear-to-r theater:from-primary theater:to-accent-amber'

/*
  A primary button that is the secondary one in Haus, where red is kept for what plays and the one
  primary action: for Retry, which Theater still draws in its accent.
*/
export const hausSecondary =
  'haus:bg-glass haus:text-text haus:hover:bg-(--cb-interaction-hover-background) haus:active:bg-(--cb-interaction-active-background)'
