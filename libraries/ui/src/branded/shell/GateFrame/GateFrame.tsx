import type { ReactNode } from 'react'

export type GateFrameProps = {
  // The app being signed in to: its wordmark, or else its name set in the theme's title face.
  app: { name: string, mark?: ReactNode },
  // Beside the app's name at the end of the header: who is signed in to Cardinal, or nothing.
  aside?: ReactNode,
  // Set in the bottom-right corner of the page.
  footer?: ReactNode,
  children: ReactNode,
}

/**
 * The page every sign-in screen stands on, before an app has a server: the app's mark across the top,
 * and a column for the screen. Theater lights it from above with its amber glow, which Haus does not
 * have, so Haus stays plain paper.
 */
export const GateFrame = ({ app, aside, footer, children }: GateFrameProps) => (
  <div data-slot="gate-frame" className="relative isolate flex min-h-dvh flex-col bg-linear-to-b from-ground to-ground-low text-text-body">
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[70vh] bg-[radial-gradient(ellipse_at_top,color-mix(in_oklab,var(--cb-color-glow)_32%,transparent),transparent_70%)]"
    />
    <header className="flex w-full flex-wrap items-center justify-between gap-s px-m pt-m">
      {app.mark ?? <p className="m-0 min-w-0 truncate type-title text-text">{app.name}</p>}
      {aside}
    </header>
    <main className="mx-auto flex w-full max-w-[46rem] flex-1 flex-col gap-l px-m pt-l pb-xl 2xl:max-w-[56rem]">
      {children}
    </main>
    {footer && <footer className="flex w-full justify-end px-m pb-m">{footer}</footer>}
  </div>
)
