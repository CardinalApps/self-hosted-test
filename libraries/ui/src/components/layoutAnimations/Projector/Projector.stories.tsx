import type { CSSProperties } from 'react'
import type { Meta, StoryObj } from '@storybook/react'

import Projector, { PROJECTOR_DEFAULTS } from './Projector'
import type { ProjectorParams } from './ProjectorRenderer'

type PreviewArgs = Omit<ProjectorParams, 'sceneColors'> & {
  scene1: string
  scene2: string
  scene3: string
  scene4: string
  scene5: string
  maxFps: number
  showCard: boolean
}

/* A stand-in for the website's product page hero: the animation fills the section and the title card sits
   over it on the left, so the piece is judged against what it has to sit behind */
const HeroPreview = ({ scene1, scene2, scene3, scene4, scene5, maxFps, showCard, ...rest }: PreviewArgs) => {
  const params: ProjectorParams = { ...rest, sceneColors: [scene1, scene2, scene3, scene4, scene5].filter(Boolean) }

  return (
    <div style={{ position: 'relative', width: '100%', height: '100vh', overflow: 'hidden', background: params.base }}>
      <Projector params={params} maxFps={maxFps} />
      {showCard && (
        <div style={cardStyle}>
          <h1 style={{ margin: 0, fontSize: 40, fontWeight: 900 }}>Cardinal Cinema</h1>
          <p style={{ margin: 0, fontSize: 20 }}>Your films and shows, beautifully organized and ready to watch.</p>
          <span style={buttonStyle}>Quick Start</span>
        </div>
      )}
    </div>
  )
}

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
  title: 'Layout Animations/Projector',
  component: HeroPreview,
  parameters: { layout: 'fullscreen' },
  argTypes: {
    base: color('Theatre'),
    baseLight: color('Theatre'),
    vignette: range(0, 1, 0.01, 'Theatre'),
    lift: range(0, 1, 0.01, 'Theatre'),

    lampX: range(-0.2, 1.2, 0.01, 'Lamp'),
    lampY: range(-0.2, 1.2, 0.01, 'Lamp'),
    lampSize: range(20, 500, 5, 'Lamp'),
    lampIntensity: range(0, 3, 0.05, 'Lamp'),
    lampColor: color('Lamp'),
    glowColor: color('Lamp'),
    glowReach: range(50, 2000, 10, 'Lamp'),

    rays: range(0, 1, 0.01, 'Slits'),
    rayCount: range(4, 160, 1, 'Slits'),
    raySpin: range(-2, 2, 0.01, 'Slits'),
    rayShimmer: range(0, 1, 0.01, 'Slits'),
    haze: range(0, 1, 0.01, 'Slits'),

    scene1: color('Scenes'),
    scene2: color('Scenes'),
    scene3: color('Scenes'),
    scene4: color('Scenes'),
    scene5: color('Scenes'),
    sceneLength: range(2, 40, 0.5, 'Scenes'),
    sceneTint: range(0, 1, 0.01, 'Scenes'),
    flicker: range(0, 0.1, 0.005, 'Scenes'),

    filmSpeed: range(0, 300, 1, 'Film'),
    cadence: range(0.5, 24, 0.5, 'Film'),
    stutter: range(0, 1, 0.01, 'Film'),
    weave: range(0, 5, 0.05, 'Film'),
    slipEvery: range(0, 60, 1, 'Film'),
    slipSize: range(0, 100, 1, 'Film'),
    holePitch: range(10, 200, 1, 'Film'),
    perfsPerFrame: range(1, 12, 1, 'Film'),
    holeWidth: range(2, 60, 1, 'Film'),
    holeHeight: range(2, 80, 1, 'Film'),
    edgeWidth: range(0, 120, 1, 'Film'),
    edgeDensity: range(0, 1, 0.01, 'Film'),
    edgeColor: color('Film'),
    frameLine: range(0, 30, 0.5, 'Film'),
    frameLineDarkness: range(0, 1, 0.01, 'Film'),

    edgeRate: range(0, 30, 0.5, 'Edges'),
    edgeJump: range(0, 3, 0.05, 'Edges'),
    edgeJitter: range(0, 1, 0.01, 'Edges'),
    edgeBlur: range(0, 1, 0.01, 'Edges'),
    edgeGhosts: range(0, 1, 0.01, 'Edges'),
    edgeFlicker: range(0, 0.3, 0.01, 'Edges'),
    edgeWeave: range(0, 6, 0.1, 'Edges'),

    wear: range(0, 1, 0.01, 'Damage'),
    scratches: range(0, 1, 0.01, 'Damage'),
    dust: range(0, 1, 0.01, 'Damage'),
    hairs: range(0, 1, 0.01, 'Damage'),
    cueMarks: range(0, 1, 0.01, 'Damage'),

    accentColor: color('Accent'),
    accentEvery: range(0.5, 15, 0.5, 'Accent'),
    accentStrength: range(0, 1, 0.01, 'Accent'),

    burnPreview: { control: 'boolean', table: { category: 'Burns' } },
    burnRate: range(0, 4, 0.05, 'Burns'),
    burnLength: range(0.05, 2, 0.01, 'Burns'),
    burnTravel: range(0, 3000, 10, 'Burns'),
    burnEcho: range(0, 1, 0.01, 'Burns'),
    burnFlicker: range(0, 1, 0.01, 'Burns'),
    burnIntensity: range(0, 1, 0.01, 'Burns'),
    burnSize: range(0.2, 3, 0.05, 'Burns'),
    burnHoles: range(0, 1, 0.01, 'Burns'),
    burnRings: range(0, 1, 0.01, 'Burns'),
    burnMarks: range(0, 1, 0.01, 'Burns'),
    burnBands: range(0, 1, 0.01, 'Burns'),
    burnColor: color('Burns'),
    burnCream: color('Burns'),

    moteDensity: range(0, 1, 0.01, 'Dust'),
    moteSize: range(0.2, 3, 0.05, 'Dust'),
    moteBrightness: range(0, 10, 0.1, 'Dust'),
    twinkle: range(0, 1, 0.01, 'Dust'),

    speed: range(0, 3, 0.05, 'Render'),
    resolutionScale: range(0.1, 1, 0.05, 'Render'),
    grain: range(0, 2, 0.05, 'Render'),
    maxFps: range(0, 60, 5, 'Render'),
    showCard: { control: 'boolean', table: { category: 'Render' } },
  },
} satisfies Meta<typeof HeroPreview>

export default meta
type Story = StoryObj<typeof meta>

const { sceneColors, ...defaults } = PROJECTOR_DEFAULTS
const [scene1, scene2, scene3, scene4, scene5] = sceneColors

export const Default: Story = {
  args: { ...defaults, scene1, scene2, scene3, scene4, scene5, maxFps: 0, showCard: true },
}

/* Every kind of burn held still in a composed set, for judging the shapes and where they sit */
export const Burns: Story = {
  args: { ...Default.args, burnPreview: true },
}
