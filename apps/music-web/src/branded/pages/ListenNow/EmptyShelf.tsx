import { useId } from 'react'
import type { ReactNode } from 'react'

import { shelfLabel } from './shelf'

// A shelf with nothing on it yet: its label and one quiet line, where legacy kept a ghost card.
export const EmptyShelf = ({ title, shelfId, hint, children }: { title: string, shelfId: string, hint?: string, children: ReactNode }) => {
  const headingId = useId()

  return (
    <section aria-labelledby={headingId} data-testid="shelf" data-shelf={shelfId} data-empty="true" className="flex min-w-0 flex-col gap-xs">
      <h2 id={headingId} title={hint} className={shelfLabel}>{title}</h2>
      <p className="m-0 type-body text-text-soft">{children}</p>
    </section>
  )
}
