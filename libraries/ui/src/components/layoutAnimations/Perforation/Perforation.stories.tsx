import type { CSSProperties } from 'react'
import type { Meta, StoryObj } from '@storybook/react'

import Perforation, { PERFORATION_DEFAULTS } from './Perforation'
import type { PerforationParams } from './PerforationRenderer'

type PreviewArgs = PerforationParams & {
  maxFps: number
  showCard: boolean
}

/* A stand-in for the website's product page hero: the animation fills the section and the title
   card sits over it on the left, so the piece is judged against what it has to sit behind */
const HeroPreview = ({ maxFps, showCard, ...params }: PreviewArgs) => (
  <div style={{ position: 'relative', width: '100%', height: '100vh', overflow: 'hidden', background: params.base }}>
    <Perforation params={params} maxFps={maxFps} />
    {showCard && (
      <div style={cardStyle}>
        <h1 style={{ margin: 0, fontSize: 40, fontWeight: 900 }}>Cardinal Media Server</h1>
        <p style={{ margin: 0, fontSize: 20 }}>Rethink how you manage, stream, and share your media.</p>
        <span style={buttonStyle}>Quick Start</span>
      </div>
    )}
  </div>
)

const cardStyle: CSSProperties = {
  position: 'absolute',
  top: '50%',
  left: '10vw',
  transform: 'translateY(-60%)',
  maxWidth: 680,
  padding: '50px 60px',
  display: 'flex',
  flexDirection: 'column',
  gap: 20,
  borderRadius: 12,
  background: '#f7f7f7',
  color: '#403f3f',
  boxShadow: '0 10px 40px rgba(0, 0, 0, 0.35)',
}

const buttonStyle: CSSProperties = {
  alignSelf: 'flex-start',
  padding: '10px 20px',
  borderRadius: 6,
  background: '#e2e2e2',
  fontWeight: 600,
}

const range = (min: number, max: number, step: number, category: string) => ({
  control: { type: 'range' as const, min, max, step },
  table: { category },
})

const meta = {
  title: 'Layout Animations/Perforation',
  component: HeroPreview,
  parameters: { layout: 'fullscreen' },
  argTypes: {
    base: { control: 'color', table: { category: 'Background' } },
    baseLight: { control: 'color', table: { category: 'Background' } },
    highlight: { control: 'color', table: { category: 'Background' } },
    highlightAmount: range(0, 1, 0.01, 'Background'),
    bgScale: range(0.2, 5, 0.05, 'Background'),
    bgDrift: range(0, 5, 0.05, 'Background'),
    vignette: range(0, 1, 0.01, 'Background'),

    cellSize: range(40, 240, 1, 'Grid'),
    dotSpacing: range(3, 40, 1, 'Grid'),
    dotRadius: range(0.3, 4, 0.05, 'Grid'),
    dotColor: { control: 'color', table: { category: 'Grid' } },
    dotOpacity: range(0, 0.5, 0.005, 'Grid'),
    dotBloom: range(0, 2, 0.05, 'Grid'),

    lightColor: { control: 'color', table: { category: 'Trains' } },
    lightColor2: { control: 'color', table: { category: 'Trains' } },
    accentColor: { control: 'color', table: { category: 'Trains' } },
    accentGap: range(0, 20, 0.5, 'Trains'),
    intensity: range(0, 3, 0.05, 'Trains'),
    trainSpeed: range(20, 1200, 10, 'Trains'),
    trainLength: range(10, 1200, 10, 'Trains'),
    trainLead: range(0.5, 80, 0.5, 'Trains'),
    density: range(0, 0.95, 0.01, 'Trains'),
    horizontalShare: range(0, 1, 0.01, 'Trains'),

    glow: range(0, 2, 0.01, 'Glow'),
    glowWidth: range(1, 40, 0.5, 'Glow'),

    speed: range(0, 3, 0.05, 'Render'),
    grain: range(0, 2, 0.05, 'Render'),
    maxFps: range(0, 60, 5, 'Render'),
    showCard: { control: 'boolean', table: { category: 'Render' } },
  },
} satisfies Meta<typeof HeroPreview>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {
  args: { ...PERFORATION_DEFAULTS, maxFps: 0, showCard: true },
}
