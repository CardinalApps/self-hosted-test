import type { ReactNode } from 'react'
import { Rule } from '@cardinalapps/branding/rule'

export type GateFrameProps = {
  // The app being signed in to: its name, set in the theme's display face, and its icon.
  app: { name: string, icon?: string },
  // Beside the app's name at the end of the header: who is signed in to Cardinal, or nothing.
  aside?: ReactNode,
  children: ReactNode,
}

/**
 * The page every sign-in screen stands on, before an app has a server: the app's icon and name over
 * the brand's heavy rule, and a column for the screen. Theater lights it from above with its amber
 * glow, which Haus does not have, so Haus stays plain paper.
 */
export const GateFrame = ({ app, aside, children }: GateFrameProps) => (
  <div data-slot="gate-frame" className="relative isolate flex min-h-dvh flex-col bg-linear-to-b from-ground to-ground-low text-text-body">
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[70vh] bg-[radial-gradient(ellipse_at_top,color-mix(in_oklab,var(--cb-color-glow)_32%,transparent),transparent_70%)]"
    />
    <header className="mx-auto flex w-full max-w-[72rem] flex-wrap items-center justify-between gap-s px-m pt-m">
      <div className="flex min-w-0 items-center gap-xs">
        {app.icon && (
          <img src={app.icon} alt="" width={40} height={40} className="size-[40px] shrink-0 rounded-thumbnail" />
        )}
        <p className="m-0 truncate type-title text-text">{app.name}</p>
      </div>
      {aside}
    </header>
    <div className="mx-auto w-full max-w-[72rem] px-m pt-s">
      <Rule weight="heavy" />
    </div>
    <main className="mx-auto flex w-full max-w-[46rem] flex-1 flex-col gap-l px-m pt-l pb-xl 2xl:max-w-[56rem]">
      {children}
    </main>
  </div>
)
