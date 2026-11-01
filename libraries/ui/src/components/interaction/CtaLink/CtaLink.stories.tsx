import type { Meta, StoryObj } from '@storybook/react'

import CtaLink from '.'

const meta = {
  title: 'Interaction/CtaLink',
  component: CtaLink,
  argTypes: {
    children: { control: 'text', table: { category: 'Content' } },
    arrow: { control: 'boolean' },
  },
} satisfies Meta<typeof CtaLink>
type Story = StoryObj<typeof meta>

export const Default: Story = {
  args: {
    href: '#',
    children: 'See pricing',
  },
}

export const Button: Story = {
  args: {
    onClick: () => {},
    children: 'Show email address',
  },
}

export const NoArrow: Story = {
  args: {
    href: '#',
    arrow: false,
    children: 'Coming soon',
  },
}

export const OnCream = () => (
  <div style={{ padding: 30, display: 'flex', gap: 30, background: 'var(--brand-face)' }}>
    <CtaLink href="#">Home</CtaLink>
    <CtaLink href="#">News</CtaLink>
    <CtaLink href="#">Contact</CtaLink>
  </div>
)

export default meta
