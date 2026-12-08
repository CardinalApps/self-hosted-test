import type { CSSProperties } from 'react'
import type { Meta, StoryObj } from '@storybook/react'

import CtaLink from '../../interaction/CtaLink'

import Slab, { SlabTitle } from '.'

const meta = {
  title: 'Layout/Slab',
  component: Slab,
  argTypes: {
    depth: { control: { type: 'range', min: 0, max: 24, step: 1 } },
    mobileDepth: { control: { type: 'range', min: 0, max: 24, step: 1 } },
    press: { control: { type: 'range', min: 0, max: 12, step: 1 } },
    interactive: { control: 'boolean' },
    children: { table: { disable: true } },
  },
  decorators: [
    (Story) => (
      <div style={{ padding: 40, background: 'var(--brand-paper)' }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof Slab>
type Story = StoryObj<typeof meta>

const Body = () => (
  <>
    <SlabTitle>Bring your music home</SlabTitle>
    <p style={{ marginBottom: 20 }}>Stream your own library from your own server, anywhere.</p>
    <CtaLink as="span">Learn more</CtaLink>
  </>
)

const row: CSSProperties = { display: 'flex', flexWrap: 'wrap', gap: 40, alignItems: 'flex-start' }

export const Default: Story = {
  args: {
    depth: 10,
    style: { maxWidth: 420 },
    children: <Body />,
  },
}

export const Interactive: Story = {
  args: {
    href: '#',
    depth: 12,
    mobileDepth: 8,
    press: 5,
    style: { maxWidth: 420 },
    children: <Body />,
  },
}

export const AsButton: Story = {
  args: {
    as: 'button',
    depth: 6,
    press: 3,
    onClick: () => {},
    children: 'Open the lightbox',
  },
}

export const Depths = () => (
  <div style={row}>
    {[2, 5, 8, 10, 14, 18].map((depth) => (
      <Slab key={depth} depth={depth} style={{ width: 160 }}>
        <SlabTitle as="h3">{depth}px</SlabTitle>
      </Slab>
    ))}
  </div>
)

export const InteractiveGrid = () => (
  <div style={{ ...row, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
    {['Remote Access', 'Secure Backups', 'Popularity Data Pool'].map((name) => (
      <Slab key={name} href="#" depth={12} press={5} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <SlabTitle as="span" style={{ margin: 0 }}>{name}</SlabTitle>
        <span>A Cardinal Cloud service.</span>
        <CtaLink as="span" style={{ marginTop: 'auto', paddingTop: 10 }}>Learn more</CtaLink>
      </Slab>
    ))}
  </div>
)

// A parent sets --solid-depth-color and every slab inside it picks up the new shadow colour
export const DepthColourOverride = () => (
  <div style={row}>
    <Slab href="#" depth={12}>
      <SlabTitle as="h3">Inherited</SlabTitle>
      <p>The theme&apos;s depth colour.</p>
    </Slab>
    <div style={{ '--solid-depth-color': '#1d4f91' } as CSSProperties}>
      <Slab href="#" depth={12}>
        <SlabTitle as="h3">Overridden</SlabTitle>
        <p>A parent sets --solid-depth-color.</p>
      </Slab>
    </div>
    <div style={{ '--solid-depth-color': 'var(--brand-ink)' } as CSSProperties}>
      <Slab href="#" depth={12}>
        <SlabTitle as="h3">Ink</SlabTitle>
        <p>Pointed at another brand token.</p>
      </Slab>
    </div>
  </div>
)

export const OnAccent = () => (
  <div style={{ margin: -40, padding: 60, background: 'var(--accent-color)' }}>
    <Slab href="#" depth={16} press={6} style={{ maxWidth: 420, background: 'var(--brand-cream)' }}>
      <Body />
    </Slab>
  </div>
)

const TOKENS = ['--brand-cream', '--brand-paper', '--brand-face', '--brand-ink', '--brand-rule', '--solid-depth-color', '--accent-color']

export const BrandTokens = () => (
  <div style={row}>
    {TOKENS.map((token) => (
      <div key={token} style={{ width: 150 }}>
        <div style={{ height: 90, marginBottom: 10, background: `var(${token})`, border: '1px solid var(--brand-rule)' }} />
        <code>{token}</code>
      </div>
    ))}
  </div>
)

export default meta
