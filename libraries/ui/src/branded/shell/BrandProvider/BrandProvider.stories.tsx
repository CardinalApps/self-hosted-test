import type { Meta, StoryObj } from '@storybook/react'
import { Button } from '@cardinalapps/branding/button'

import { BrandProvider } from './BrandProvider'

const meta = {
  title: 'Branded/Shell/BrandProvider',
  component: BrandProvider,
} satisfies Meta<typeof BrandProvider>

export default meta

/*
  A stand-in that shows the brand renders: its fonts, type steps, spacing names, grounds and a
  primitive. The toolbar's brand is applied by the preview, so this story does not set one.
*/
export const Placeholder: StoryObj = {
  render: () => (
    <main className="flex min-h-dvh flex-col gap-l p-xl">
      <header className="flex flex-col gap-xs">
        <p className="type-label text-text-soft">Cardinal</p>
        <h1 className="type-display-m text-text">Who&apos;s watching</h1>
        <p className="type-body text-text-body">The branded layer renders with the brand&apos;s own tokens and faces.</p>
      </header>
      <section className="flex flex-col gap-s bg-ground-low p-m">
        <h2 className="type-heading text-text">Primitives</h2>
        <div className="flex flex-wrap items-center gap-s">
          <Button intent="primary">Continue</Button>
          <Button intent="secondary">Switch user</Button>
          <Button intent="ghost">Cancel</Button>
        </div>
      </section>
    </main>
  ),
}
