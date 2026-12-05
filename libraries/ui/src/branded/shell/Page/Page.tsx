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

// A page arriving: a short fade and rise as it mounts, and nothing under reduced motion.
export const pageArrival = 'transition-[opacity,translate] duration-base ease-standard starting:opacity-0 starting:translate-y-xs motion-reduce:transition-none'

/*
  A page in the sidebar shell: its title, its actions beside it, and its content below, inside the
  page gutter. Sections in it are grouped by space, never boxed.
*/
export const Page = ({ title, actions, showTitle = true, children, 'data-testid': testId }: PageProps) => (
  <div data-testid={testId} data-slot="page" className={`flex flex-col gap-l pt-m pb-xl ${gutter} ${pageArrival}`}>
    {showTitle && (
      <header className="flex flex-wrap items-end justify-between gap-s">
        <h1 data-testid="page-title" className={pageTitle}>{title}</h1>
        {actions && <div className="flex items-center gap-xs">{actions}</div>}
      </header>
    )}
    {children}
  </div>
)
