import type { ReactNode } from 'react'
import { Text } from '@cardinalapps/branding/text'

import { Backdrop } from '../../media/Backdrop'
import { gutter } from '../Layout'

/*
  A screen that stands in for the whole app (the crash screen, a server that doesn't answer): the
  dim backdrop, the amber rule, and a column of words and buttons.
*/
export const ScreenMessage = ({ children, testId }: { children: ReactNode, testId: string }) => (
  <div data-testid={testId} className={`relative isolate flex min-h-dvh flex-col justify-center py-xl md:justify-start md:pt-[min(28vh,18.75rem)] ${gutter} 2xl:ps-[12rem]`}>
    <Backdrop tone="dim" fixed />
    <main className="flex max-w-[87.5rem] flex-col items-start gap-s">
      <span aria-hidden="true" className="mb-xs block h-[0.375rem] w-[4.5rem] rounded-progress bg-label" />
      {children}
    </main>
  </div>
)

/*
  The screen's one line of display type: Theater's TV-sized step, or, where a web app in Haus passes
  its own `type-*` utilities as `className`, those.
*/
export const ScreenTitle = ({ className, children }: { className?: string, children: ReactNode }) => (
  className
    ? <h1 className={`m-0 text-text ${className}`}>{children}</h1>
    : <Text step="display-xl" level={1} className="m-0 text-text">{children}</Text>
)
