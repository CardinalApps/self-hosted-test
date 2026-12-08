import type { CSSProperties } from 'react'
import type { Meta, StoryObj } from '@storybook/react'

import Bokeh, { BOKEH_DEFAULTS } from './Bokeh'
import type { BokehParams } from './BokehRenderer'

type PreviewArgs = BokehParams & {
  maxFps: number
  showCard: boolean
}

/* A stand-in for the website's product page hero: the animation fills the section and the title
   card sits over it on the left, so the piece is judged against what it has to sit behind */
const HeroPreview = ({ maxFps, showCard, ...params }: PreviewArgs) => (
  <div style={{ position: 'relative', width: '100%', height: '100vh', overflow: 'hidden', background: params.base }}>
    <Bokeh params={params} maxFps={maxFps} />
    {showCard && (
      <div style={cardStyle}>
        <h1 style={{ margin: 0, fontSize: 40, fontWeight: 900 }}>Cardinal Photos</h1>
        <p style={{ margin: 0, fontSize: 20 }}>Every photo and video you own, in one private library.</p>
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

const color = (category: string) => ({ control: 'color' as const, table: { category } })

const meta = {
  title: 'Layout Animations/Bokeh',
  component: HeroPreview,
  parameters: { layout: 'fullscreen' },
  argTypes: {
    base: color('Night'),
    baseLight: color('Night'),
    vignette: range(0, 1, 0.01, 'Night'),

    sodium: color('Palette'),
    gold: color('Palette'),
    cream: color('Palette'),
    orange: color('Palette'),
    signalGreen: color('Palette'),
    mint: color('Palette'),
    olive: color('Palette'),
    brown: color('Palette'),
    mauve: color('Palette'),
    glowGreen: color('Palette'),
    glowAmber: color('Palette'),

    vanishX: range(0.3, 0.95, 0.01, 'Street'),
    vanishY: range(0.2, 0.7, 0.01, 'Street'),
    focal: range(0.4, 2, 0.01, 'Street'),
    travel: range(0, 5, 0.05, 'Street'),
    lampSpacing: range(4, 30, 0.5, 'Street'),
    windowDensity: range(0, 1.5, 0.01, 'Street'),
    reflections: range(0, 2, 0.01, 'Street'),
    glows: range(0, 2, 0.01, 'Street'),

    focusDistance: range(10, 150, 1, 'Lens'),
    blur: range(0, 3, 0.01, 'Lens'),
    breath: range(0, 1, 0.01, 'Lens'),
    breathEvery: range(8, 40, 0.5, 'Lens'),
    pinSize: range(0.5, 4, 0.05, 'Lens'),
    energy: range(0, 2, 0.05, 'Lens'),
    rim: range(0, 1, 0.01, 'Lens'),
    ripple: range(0, 1, 0.01, 'Lens'),
    mottle: range(0, 1, 0.01, 'Lens'),
    halation: range(0, 2, 0.01, 'Lens'),
    fringe: range(0, 0.05, 0.001, 'Lens'),
    exposure: range(0, 4, 0.01, 'Lens'),

    accentColor: color('Accent'),
    accentIntensity: range(0, 4, 0.01, 'Accent'),

    speed: range(0, 3, 0.05, 'Render'),
    grain: range(0, 2, 0.05, 'Render'),
    chime: range(0, 4, 0.05, 'Render'),
    chimeReach: range(0, 150, 1, 'Render'),
    maxFps: range(0, 60, 5, 'Render'),
    showCard: { control: 'boolean', table: { category: 'Render' } },
  },
} satisfies Meta<typeof HeroPreview>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {
  args: { ...BOKEH_DEFAULTS, maxFps: 0, showCard: true },
}
