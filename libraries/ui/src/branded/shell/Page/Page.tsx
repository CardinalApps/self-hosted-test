import type { ReactNode } from 'react'

import { gutter } from '../Layout'

export type PageProps = {
  // The page's one line of display type.
  title: ReactNode,
  // At the title's end: the page's few actions (Play, Shuffle, a sort).
  actions?: ReactNode,
  // Off for a page whose hero carries its own title (an artist, a release): it gives the h1 itself.
  showTitle?: boolean,
  children?: ReactNode,
  'data-testid'?: string,
}

// The page title's type: a heading on a phone, the display step from a tablet up.
export const pageTitle = 'm-0 min-w-0 text-text type-heading md:type-display-m text-balance'

/*
  How wide a page's content runs: up to about 1,200px, from the start, so a wide window doesn't
  stretch rows and columns across it. Each of the page's own blocks takes the measure; what sits
  behind the page (an artwork wash) still runs to the edges.
*/
export const pageMeasure = '[&>*]:max-w-[75rem]'

// A page arriving: a short fade and rise as it mounts, and nothing under reduced motion.
export const pageArrival = 'transition-[opacity,translate] duration-base ease-standard starting:opacity-0 starting:translate-y-xs motion-reduce:transition-none'

/*
  A page in the sidebar shell: its title, its actions beside it, and its content below, inside the
  page gutter. Sections in it are grouped by space, never boxed.
*/
export const Page = ({ title, actions, showTitle = true, children, 'data-testid': testId }: PageProps) => (
  <div data-testid={testId} data-slot="page" className={`flex flex-col gap-l pt-m pb-xl ${pageMeasure} ${gutter} ${pageArrival}`}>
    {/* A phone's title row is a control's height with or without actions beside it, so titles sit alike on every page. */}
    {showTitle && (
      <header className="flex min-h-[2.75rem] flex-wrap items-center justify-between gap-s md:items-end">
        <h1 data-testid="page-title" className={pageTitle}>{title}</h1>
        {actions && <div className="flex items-center gap-xs">{actions}</div>}
      </header>
    )}
    {children}
  </div>
)
