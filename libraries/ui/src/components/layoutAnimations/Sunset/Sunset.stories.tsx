import type { CSSProperties } from 'react'
import type { Meta, StoryObj } from '@storybook/react'

import Sunset, { SUNSET_DEFAULTS } from './Sunset'
import type { SunsetParams } from './SunsetRenderer'

type PreviewArgs = SunsetParams & {
  maxFps: number
  showCard: boolean
}

/* A stand-in for the website's product page hero: the animation fills the section and the title
   card sits over it on the left, so the piece is judged against what it has to sit behind */
const HeroScene = ({ maxFps, showCard, paused, ...params }: PreviewArgs & { paused?: boolean }) => (
  <div style={{ position: 'relative', width: '100%', height: '100vh', overflow: 'hidden', background: params.skyTop }}>
    <Sunset params={params} maxFps={maxFps} paused={paused} />
    {showCard && (
      <div style={cardStyle}>
        <h1 style={{ margin: 0, fontSize: 40, fontWeight: 900 }}>Cardinal Music</h1>
        <p style={{ margin: 0, fontSize: 20 }}>Your music library, streamed from your own server to every device.</p>
        <span style={buttonStyle}>Quick Start</span>
      </div>
    )}
  </div>
)

const HeroPreview = (args: PreviewArgs) => <HeroScene {...args} />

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
  title: 'Layout Animations/Sunset',
  component: HeroPreview,
  parameters: { layout: 'fullscreen' },
  argTypes: {
    skyTop: { control: 'color', table: { category: 'Colour' } },
    skyMid: { control: 'color', table: { category: 'Colour' } },
    skyLow: { control: 'color', table: { category: 'Colour' } },
    horizon: { control: 'color', table: { category: 'Colour' } },
    sunTop: { control: 'color', table: { category: 'Colour' } },
    sunBottom: { control: 'color', table: { category: 'Colour' } },
    ground: { control: 'color', table: { category: 'Colour' } },
    grid: { control: 'color', table: { category: 'Colour' } },
    skyGrid: { control: 'color', table: { category: 'Colour' } },
    mountain: { control: 'color', table: { category: 'Colour' } },
    ridge: { control: 'color', table: { category: 'Colour' } },
    road: { control: 'color', table: { category: 'Colour' } },
    roadLine: { control: 'color', table: { category: 'Colour' } },
    palm: { control: 'color', table: { category: 'Colour' } },
    tapeShell: { control: 'color', table: { category: 'Colour' } },
    tapeLabel: { control: 'color', table: { category: 'Colour' } },
    tapeStripe: { control: 'color', table: { category: 'Colour' } },
    tapeStripe2: { control: 'color', table: { category: 'Colour' } },

    vanishX: range(0, 1, 0.01, 'Layout'),
    horizonY: range(0.2, 0.9, 0.01, 'Layout'),
    roadOffset: range(-3, 8, 0.01, 'Layout'),
    roadWidth: range(0.1, 4, 0.01, 'Layout'),
    gridSize: range(0.2, 4, 0.01, 'Layout'),
    palmSize: range(0.1, 1, 0.01, 'Layout'),
    mountainHeight: range(0, 0.3, 0.005, 'Layout'),

    tapeLane: range(-1, 1, 0.01, 'Mixtape'),
    tapeDistance: range(1.5, 20, 0.05, 'Mixtape'),
    tapeSize: range(0.1, 3, 0.01, 'Mixtape'),
    walkRate: range(0, 20, 0.5, 'Mixtape'),
    travelSpeed: range(0, 10, 0.05, 'Mixtape'),
    palmSway: range(0, 0.6, 0.01, 'Mixtape'),

    sunSize: range(0.05, 0.6, 0.005, 'Sun and sky'),
    sunSet: range(0, 1, 0.01, 'Sun and sky'),
    sunStripes: range(0, 16, 1, 'Sun and sky'),
    skyGridAmount: range(0, 1, 0.01, 'Sun and sky'),
    stars: range(0, 3, 0.05, 'Sun and sky'),

    pixelSize: range(1, 10, 0.5, 'Drawing style'),
    colorLevels: range(2, 64, 1, 'Drawing style'),
    dither: range(0, 1, 0.01, 'Drawing style'),
    scanlines: range(0, 1, 0.01, 'Drawing style'),

    maxFps: range(0, 60, 5, 'Render'),
    showCard: { control: 'boolean', table: { category: 'Render' } },
  },
} satisfies Meta<typeof HeroPreview>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {
  args: { ...SUNSET_DEFAULTS, maxFps: 0, showCard: true },
}

