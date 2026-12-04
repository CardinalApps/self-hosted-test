import { Icon, type Glyph } from '@cardinalapps/branding/icon'
import type { ReactNode } from 'react'

import { cn } from '../../forms/recipes'

export type EmptyStateProps = {
  /** A glyph for what is missing: a film slate for no films. */
  icon?: Glyph,
  /** What is empty, in a short sentence-case line: "No films yet". */
  title: ReactNode,
  /** Why, and what would fill it, in a sentence or two. */
  children?: ReactNode,
  /** At most one way forward, usually a Button. */
  action?: ReactNode,
  /** `page` stands in for a whole page's content; `inline` for a shelf or a panel. */
  size?: 'page' | 'inline',
  className?: string,
  'data-testid'?: string,
}

/**
 * Where content would be and is not: a library with nothing in it, a search with no results, an
 * empty history. A glyph, a line saying what is empty, a sentence of why, and at most one action,
 * centred and quiet. A failure is not empty: that is a Toast, or a quiet line on its row.
 */
export const EmptyState = ({ icon, title, children, action, size = 'page', className, 'data-testid': testId }: EmptyStateProps) => (
  <section
    data-slot="empty-state"
    data-size={size}
    data-testid={testId}
    className={cn('flex flex-col items-center gap-s text-center', size === 'page' ? 'px-m py-xl' : 'p-m', className)}
  >
    {icon && (
      <span
        aria-hidden="true"
        className={cn('grid size-[2.5em] place-items-center rounded-circle bg-surface-hover text-text-soft', size === 'page' ? 'type-title' : 'type-body')}
      >
        <Icon icon={icon} />
      </span>
    )}
    <div className="flex max-w-[48ch] flex-col gap-2xs">
      <h2 className={cn('m-0 text-text', size === 'page' ? 'type-heading' : 'type-title')}>{title}</h2>
      {children && <p className="m-0 type-body text-text-soft">{children}</p>}
    </div>
    {action}
  </section>
)
