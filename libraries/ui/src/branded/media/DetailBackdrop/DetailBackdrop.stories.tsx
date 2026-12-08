import type { Meta, StoryObj } from '@storybook/react'

import { fakeArt } from '../PosterCard/fixtures'
import { DetailBackdrop } from './DetailBackdrop'

const meta = {
  title: 'Branded/Media/DetailBackdrop',
  component: DetailBackdrop,
  parameters: { layout: 'fullscreen' },
  decorators: [(Story) => <div className="relative isolate min-h-dvh"><Story /></div>],
} satisfies Meta<typeof DetailBackdrop>

export default meta

type Story = StoryObj<typeof meta>

export const WithArt: Story = { args: { art: fakeArt('', 'landscape', 200), paletteKey: 'Sintel' } }

export const Wash: Story = { args: { art: null, paletteKey: 'Sintel' } }

export const AnotherWash: Story = { args: { art: null, paletteKey: 'Tears of Steel' } }
