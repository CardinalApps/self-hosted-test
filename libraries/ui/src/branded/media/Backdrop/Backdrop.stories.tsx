import type { Meta, StoryObj } from '@storybook/react'
import { Button } from '@cardinalapps/branding/button'
import { Text } from '@cardinalapps/branding/text'

import { fakeArt, LONG_TITLE } from '../PosterCard/fixtures'
import { Backdrop, Hero } from './Backdrop'

const Words = ({ title }: { title: string }) => (
  <>
    <Text step="display-xl" level={1} className="m-0 text-text">{title}</Text>
    <p className="m-0 type-title font-normal text-text-body">2010  ·  PG-13  ·  14 min</p>
    <div className="flex gap-s"><Button intent="primary" size="lg">Resume</Button><Button intent="secondary" size="lg">Start over</Button></div>
  </>
)

const meta = {
  title: 'Branded/Media/Backdrop',
  component: Hero,
  parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof Hero>

export default meta

type Story = StoryObj<typeof meta>

export const WithArt: Story = { args: { art: fakeArt('', 'landscape', 200), placement: 'shelf', children: <Words title="Sintel" /> } }

export const MissingArt: Story = { args: { art: null, placement: 'shelf', children: <Words title="Sintel" /> } }

export const LongTitle: Story = { args: { art: fakeArt('', 'landscape', 30), placement: 'shelf', children: <Words title={LONG_TITLE} /> } }

export const Ground: StoryObj = {
  render: () => (
    <div className="grid min-h-dvh grid-cols-2">
      <div className="relative isolate p-l type-title text-text">glow<Backdrop /></div>
      <div className="relative isolate p-l type-title text-text">dim<Backdrop tone="dim" /></div>
    </div>
  ),
}
