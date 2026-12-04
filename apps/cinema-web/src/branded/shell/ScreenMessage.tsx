import type { ReactNode } from 'react'
import { Backdrop } from '@cardinalapps/ui/media/Backdrop'
import { gutter } from '@cardinalapps/ui/shell/Layout'

/*
  A screen that stands in for the whole app (the crash screen, a server that doesn't answer): the
  dim backdrop, the amber rule, and a column of words and buttons.
*/
const ScreenMessage = ({ children, testId }: { children: ReactNode, testId: string }) => (
  <div data-testid={testId} className={`relative isolate flex min-h-dvh flex-col justify-center py-xl md:justify-start md:pt-[min(28vh,18.75rem)] ${gutter} 2xl:ps-[12rem]`}>
    <Backdrop tone="dim" fixed />
    <main className="flex max-w-[87.5rem] flex-col items-start gap-s">
      <span aria-hidden="true" className="mb-xs block h-[0.375rem] w-[4.5rem] rounded-progress bg-label" />
      {children}
    </main>
  </div>
)

export default ScreenMessage
