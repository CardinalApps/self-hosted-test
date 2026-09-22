import { useRef } from 'react'
import type { CSSProperties } from 'react'
import type { Meta, StoryObj } from '@storybook/react'

import Loom, { LOOM_DEFAULTS, LOOM_PRESETS } from './Loom'
import type { LoomParams } from './LoomRenderer'

type PreviewArgs = Omit<LoomParams, 'colors'> & {
  color1: string
  color2: string
  color3: string
  color4: string
  color5: string
  color6: string
  textColor: string
  maxFps: number
}

/* A stand-in for the website hero: tagline, glass card with the join pill and three boxes, so the
   piece is judged against the thing it has to sit behind */
const HeroPreview = (args: PreviewArgs) => {
  const cardRef = useRef<HTMLDivElement>(null)
  const { color1, color2, color3, color4, color5, color6, textColor, maxFps, ...rest } = args
  const params: Partial<LoomParams> = { ...rest, colors: [color1, color2, color3, color4, color5, color6].filter(Boolean) }

  return (
    <div style={{ position: 'relative', width: '100%', height: '100vh', overflow: 'hidden', background: args.base, color: textColor }}>
      <Loom params={params} frameRef={cardRef} maxFps={maxFps} className="loom-preview" />
      <div style={overlayStyle}>
        <h1 style={taglineStyle}>
          Apps for the <span style={{ color: '#cc4c43' }}>sophisticated</span> self-hoster.
        </h1>
        <div ref={cardRef} className="glass" style={cardStyle}>
          <div className="glass" style={pillStyle}>
            <span style={{ fontWeight: 700, fontSize: 20, paddingRight: 30, borderRight: '1px solid #b6b6b64d' }}>Join a Media Server</span>
            <span style={{ paddingLeft: 30, fontSize: 18, opacity: 0.6 }}>Enter invite code (coming in 2026)</span>
          </div>
          <div style={{ display: 'flex', gap: 20 }}>
            {['Self-host your own Media Server', 'Try the live demo', 'Latest news'].map((title) => (
              <div key={title} className="glass" style={boxStyle}>
                <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0 }}>{title}</h3>
                <p style={{ fontSize: 14, opacity: 0.7, margin: 0 }}>A line of supporting copy sits here.</p>
                <span className="glass" style={buttonStyle}>Button</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

const overlayStyle: CSSProperties = {
  position: 'absolute',
  inset: 0,
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 40,
  padding: 20,
}

const taglineStyle: CSSProperties = {
  width: '100%',
  maxWidth: 1100,
  margin: 0,
  fontSize: 'min(68px, 5.8vw)',
  fontWeight: 900,
  lineHeight: '1.1em',
  whiteSpace: 'nowrap',
  textAlign: 'center',
}

const cardStyle: CSSProperties = {
  width: '100%',
  maxWidth: 1100,
  padding: 50,
  borderRadius: 12,
  display: 'flex',
  flexDirection: 'column',
  gap: 40,
}

const pillStyle: CSSProperties = {
  padding: '22px 40px',
  borderRadius: 100,
  display: 'flex',
  alignItems: 'center',
}

const boxStyle: CSSProperties = {
  flex: 1,
  padding: 25,
  borderRadius: 18,
  display: 'flex',
  flexDirection: 'column',
  gap: 15,
}

const buttonStyle: CSSProperties = {
  alignSelf: 'flex-start',
  marginTop: 'auto',
  padding: '7px 15px',
  borderRadius: 20,
  fontSize: 13,
  fontWeight: 600,
}

const range = (min: number, max: number, step: number, category: string) => ({
  control: { type: 'range' as const, min, max, step },
  table: { category },
})

const meta = {
  title: 'Layout Animations/Loom',
  component: HeroPreview,
  parameters: { layout: 'fullscreen' },
  argTypes: {
    color1: { control: 'color', table: { category: 'Colours' } },
    color2: { control: 'color', table: { category: 'Colours' } },
    color3: { control: 'color', table: { category: 'Colours' } },
    color4: { control: 'color', table: { category: 'Colours' } },
    color5: { control: 'color', table: { category: 'Colours' } },
    color6: { control: 'color', table: { category: 'Colours' } },
    base: { control: 'color', table: { category: 'Colours' } },
    textColor: { control: 'color', table: { category: 'Colours' } },
    colorStep: range(1, 60, 1, 'Colours'),

    fieldScale: range(0.5, 4, 0.05, 'Wash'),
    fieldStrength: range(0, 1, 0.01, 'Wash'),
    warp: range(0, 1.5, 0.01, 'Wash'),

    threadCount: range(0, 8, 1, 'Threads'),
    threadAmp: range(0, 0.4, 0.005, 'Threads'),
    threadFreq: range(0.25, 5, 0.05, 'Threads'),
    threadWidth: range(0.5, 5, 0.1, 'Threads'),
    glow: range(0, 1, 0.01, 'Threads'),
    threadOpacity: range(0, 1, 0.01, 'Threads'),
    electric: range(0, 1, 0.01, 'Threads'),
    spread: range(0, 0.5, 0.01, 'Threads'),
    gather: range(0, 1, 0.01, 'Threads'),
    gatherWidth: range(0, 0.5, 0.01, 'Threads'),
    gatherSpread: range(0, 0.2, 0.005, 'Threads'),

    frameGlow: range(0, 1, 0.01, 'Frame'),
    frameRepel: range(0, 120, 1, 'Frame'),
    frameCalm: range(0, 1, 0.01, 'Frame'),
    frameRadius: range(0, 40, 1, 'Frame'),

    speed: range(0, 3, 0.05, 'Render'),
    resolutionScale: range(0.2, 1, 0.05, 'Render'),
    grain: range(0, 1, 0.01, 'Render'),
    maxFps: range(0, 60, 5, 'Render'),
  },
} satisfies Meta<typeof HeroPreview>

export default meta
type Story = StoryObj<typeof meta>

const toArgs = (preset: Partial<LoomParams>, textColor: string): PreviewArgs => {
  const { colors, ...rest } = { ...LOOM_DEFAULTS, ...preset }
  return {
    ...rest,
    color1: colors[0],
    color2: colors[1],
    color3: colors[2],
    color4: colors[3],
    color5: colors[4],
    color6: colors[5] ?? '',
    textColor,
    maxFps: 0,
  }
}

export const Light: Story = {
  args: toArgs(LOOM_PRESETS.light, '#403f3f'),
}

export const Dark: Story = {
  args: toArgs(LOOM_PRESETS.dark, '#e6e6e6'),
}
