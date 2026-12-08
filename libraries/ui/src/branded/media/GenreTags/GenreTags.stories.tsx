import type { Meta, StoryObj } from '@storybook/react'

import { GenreTags } from './GenreTags'

const meta = {
  title: 'Branded/Media/GenreTags',
  component: GenreTags,
} satisfies Meta<typeof GenreTags>

export default meta

type Story = StoryObj<typeof meta>

export const Few: Story = { args: { names: ['Animation', 'Fantasy'] } }

export const Many: Story = { args: { names: ['Animation', 'Fantasy', 'Science fiction', 'Drama', 'Adventure', 'Family', 'Mystery'] } }
