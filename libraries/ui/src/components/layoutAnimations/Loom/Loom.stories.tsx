import { useEffect, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import type { Meta, StoryObj } from '@storybook/react'

import Loom, { LOOM_DEFAULTS, LOOM_PRESETS, loomColorsFromAppearance } from './Loom'
import { LOOM_MAX_COLORS } from './LoomRenderer'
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

type SceneProps = {
  params: Partial<LoomParams>
  base: string
  textColor: string
  maxFps: number
  paused?: boolean
  /* Changing the key remounts Loom, which restarts its clock */
  loomKey?: number
}

/* A stand-in for the website hero: tagline, glass card with the join pill and three boxes, so the
   piece is judged against the thing it has to sit behind */
const HeroScene = ({ params, base, textColor, maxFps, paused = false, loomKey = 0 }: SceneProps) => {
  const cardRef = useRef<HTMLDivElement>(null)

  return (
    <div style={{ position: 'relative', width: '100%', height: '100vh', overflow: 'hidden', background: base, color: textColor }}>
      <Loom key={loomKey} params={params} frameRef={cardRef} maxFps={maxFps} paused={paused} className="loom-preview" />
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

/* Splits the story args into the six colour slots and everything Loom takes as-is */
const splitArgs = ({ color1, color2, color3, color4, color5, color6, textColor, maxFps, ...params }: PreviewArgs) => ({
  slots: [color1, color2, color3, color4, color5, color6].filter(Boolean),
  textColor,
  maxFps,
  params,
})

const HeroPreview = (args: PreviewArgs) => {
  const { slots, textColor, maxFps, params } = splitArgs(args)
  return <HeroScene params={{ ...params, colors: slots }} base={args.base} textColor={textColor} maxFps={maxFps} />
}

/* The picker speaks in order of appearance (what a visitor sees first, second, ...), which is also
   what the website's hero palette setting takes; Loom wants that list rotated so the opening pair sits at the tail */
const toAppearance = (colors: string[]) => (colors.length > 2 ? [...colors.slice(-2), ...colors.slice(0, -2)] : colors)

type Candidate = { name: string, colors: string[] }

const CANDIDATES: Candidate[] = [
  { name: 'Shipped light preset', colors: toAppearance(LOOM_DEFAULTS.colors) },
  { name: 'Shipped dark preset', colors: toAppearance(LOOM_PRESETS.dark.colors ?? []) },
  { name: 'Teal + deep blue, then gold, lime, plum, coral', colors: ['#2bb5a0', '#3f6fd1', '#f0c14b', '#a5d64c', '#8d5bc6', '#f47a5e'] },
  { name: 'Forest + teal, then sky, sand, plum, ember', colors: ['#2e8b6e', '#1f9fb0', '#8ec5ea', '#e8d5a6', '#7a5cd6', '#e0664f'] },
  { name: 'Teal + indigo, then lime, gold, magenta, orange', colors: ['#1fa39a', '#4b4fd6', '#9bd43a', '#f2b33d', '#d43f8f', '#f0812f'] },
  { name: 'Ocean: deep blue + cyan, then emerald, gold, violet, coral', colors: ['#2457c5', '#22b8d4', '#27a86a', '#f1c040', '#8b4fd8', '#f26d5b'] },
  { name: 'Emerald + navy, then sky, amber, plum, crimson', colors: ['#1e9e63', '#2a3f9e', '#5cb7ec', '#f2a83b', '#7a3fb0', '#d63a55'] },
  { name: 'Petrol + violet, then mint, gold, lime, rose', colors: ['#20737f', '#6e4fd1', '#5fd6b1', '#f0c14b', '#a9d64c', '#ec6f9e'] },
  { name: 'Deep teal + royal purple, then chartreuse, tangerine, sky, magenta', colors: ['#177f7a', '#5b3fbf', '#b9d838', '#f28a2e', '#4fb4ea', '#d1409a'] },
  { name: 'Jade + cobalt, then sunflower, orchid, sea green, vermilion', colors: ['#2fa987', '#2e5fd9', '#f5c43b', '#c05fd0', '#3fbf8f', '#e4553c'] },
  { name: 'Deep cyan + forest, then mustard, violet, sky, brick', colors: ['#1195b3', '#2b7a4b', '#e0b23a', '#7d52c9', '#62b7ec', '#c8503f'] },
  { name: 'Ivory + gold, then teal, pearl, deep teal, amber', colors: ['#f7f1e1', '#e6b83a', '#1fa39a', '#eef3f0', '#177f7a', '#f2c65e'] },
]

const hsl = (h: number, s: number, l: number) => {
  const a = s * Math.min(l, 1 - l)
  const f = (n: number) => {
    const k = (n + h / 30) % 12
    return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))
  }
  return '#' + [f(0), f(8), f(4)].map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('')
}

/* Six hues at least 28 degrees apart, so a random draw never lands on two near-identical colours */
const randomPalette = (vivid: boolean) => {
  const hues: number[] = []
  while (hues.length < 6) {
    const h = Math.random() * 360
    if (hues.every((x) => Math.min(Math.abs(x - h), 360 - Math.abs(x - h)) > 28)) {
      hues.push(h)
    }
  }
  return hues.map((h) => (vivid
    ? hsl(h, 0.6 + Math.random() * 0.25, 0.5 + Math.random() * 0.12)
    : hsl(h, 0.5 + Math.random() * 0.25, 0.7 + Math.random() * 0.1)))
}

const parseCodes = (text: string) => text
  .split(/[\s,]+/)
  .filter((code) => /^#?[0-9a-f]{6}$/i.test(code))
  .map((code) => (code.startsWith('#') ? code : `#${code}`).toLowerCase())
  .slice(0, LOOM_MAX_COLORS)

/* The hero scene with a palette panel over it. Every change restarts the clock so the opening is
   what gets judged, since that is the first impression the palette makes. */
const Picker = (args: PreviewArgs) => {
  const { textColor, maxFps, params: tuning } = splitArgs(args)
  const [candidates, setCandidates] = useState(CANDIDATES)
  const [active, setActive] = useState(0)
  const [appearance, setAppearance] = useState(CANDIDATES[0].colors)
  const [text, setText] = useState(CANDIDATES[0].colors.join(', '))
  const [run, setRun] = useState(0)
  const [paused, setPaused] = useState(false)
  const [hidden, setHidden] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  // Mirrors Loom's own clock, which starts on mount and holds while paused
  const clock = useRef({ start: performance.now(), pausedAt: 0 })

  useEffect(() => {
    const id = window.setInterval(() => {
      const { start, pausedAt } = clock.current
      setElapsed(((pausedAt || performance.now()) - start) / 1000)
    }, 100)
    return () => window.clearInterval(id)
  }, [])

  const restart = () => {
    clock.current = { start: performance.now(), pausedAt: 0 }
    setPaused(false)
    setRun((n) => n + 1)
  }

  const apply = (colors: string[], index: number) => {
    setAppearance(colors)
    setText(colors.join(', '))
    setActive(index)
    restart()
  }

  const togglePause = () => {
    const c = clock.current
    if (paused) {
      c.start += performance.now() - c.pausedAt
      c.pausedAt = 0
    } else {
      c.pausedAt = performance.now()
    }
    setPaused(!paused)
  }

  const shuffle = (vivid: boolean) => {
    const next = { name: `Random ${vivid ? 'vivid' : 'pastel'} #${candidates.length - CANDIDATES.length + 1}`, colors: randomPalette(vivid) }
    setCandidates([...candidates, next])
    apply(next.colors, candidates.length)
  }

  const onText = (value: string) => {
    setText(value)
    const codes = parseCodes(value)
    if (codes.length >= 2) {
      setAppearance(codes)
      setActive(-1)
      restart()
    }
  }

  const params: Partial<LoomParams> = { ...tuning, colors: loomColorsFromAppearance(appearance) }

  return (
    <>
      <HeroScene params={params} base={args.base} textColor={textColor} maxFps={maxFps} paused={paused} loomKey={run} />
      <div style={panelStyle}>
        <div style={barStyle}>
          <button type="button" style={panelButtonStyle} onClick={restart}>Restart</button>
          <button type="button" style={panelButtonStyle} onClick={togglePause}>{paused ? 'Resume' : 'Pause'}</button>
          <button type="button" style={panelButtonStyle} onClick={() => setHidden(!hidden)}>{hidden ? 'Show' : 'Hide'}</button>
          <span style={clockStyle}>{elapsed.toFixed(1)} s</span>
        </div>
        {!hidden && (
          <>
            <div style={barStyle}>
              <button type="button" style={panelButtonStyle} onClick={() => shuffle(false)}>Shuffle pastel</button>
              <button type="button" style={panelButtonStyle} onClick={() => shuffle(true)}>Shuffle vivid</button>
            </div>
            <p style={hintStyle}>
              Click a palette and the clock restarts so you see its opening. Swatches and codes are in order of
              appearance: the first two are what shows at load.
            </p>
            {candidates.map((candidate, index) => (
              <button
                key={candidate.name}
                type="button"
                style={{ ...candidateStyle, ...(index === active ? activeCandidateStyle : null) }}
                onClick={() => apply(candidate.colors, index)}
              >
                {candidate.name}
                <span style={swatchRowStyle}>
                  {candidate.colors.map((color, i) => <i key={i} style={{ ...swatchStyle, background: color }} />)}
                </span>
              </button>
            ))}
            <textarea rows={2} spellCheck={false} style={textareaStyle} value={text} onChange={(e) => onText(e.target.value)} />
            <p style={hintStyle}>
              Edit the codes above (order of appearance, up to {LOOM_MAX_COLORS}) and it applies live. This is the
              list the website's hero palette setting takes, verbatim.
            </p>
          </>
        )}
      </div>
    </>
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

const panelStyle: CSSProperties = {
  position: 'fixed',
  top: 16,
  left: 16,
  width: 360,
  maxHeight: 'calc(100% - 32px)',
  overflow: 'auto',
  boxSizing: 'border-box',
  padding: 12,
  borderRadius: 12,
  border: '1px solid #ddd',
  background: 'rgba(255, 255, 255, 0.92)',
  boxShadow: '0 6px 30px rgba(0, 0, 0, 0.15)',
  color: '#333',
  font: '14px/1.4 system-ui, sans-serif',
}

const barStyle: CSSProperties = {
  display: 'flex',
  gap: 8,
  alignItems: 'center',
  marginBottom: 10,
}

const panelButtonStyle: CSSProperties = {
  padding: '6px 10px',
  border: '1px solid #ccc',
  borderRadius: 8,
  background: '#fff',
  color: 'inherit',
  font: 'inherit',
  cursor: 'pointer',
}

const clockStyle: CSSProperties = {
  marginLeft: 'auto',
  fontVariantNumeric: 'tabular-nums',
  fontWeight: 600,
}

const hintStyle: CSSProperties = {
  margin: '8px 0 0',
  color: '#666',
  fontSize: 12,
}

const candidateStyle: CSSProperties = {
  display: 'block',
  width: '100%',
  textAlign: 'left',
  padding: '8px 10px',
  margin: '4px 0',
  border: '1px solid #ddd',
  borderRadius: 8,
  background: '#fff',
  color: 'inherit',
  font: 'inherit',
  cursor: 'pointer',
}

const activeCandidateStyle: CSSProperties = {
  border: '1px solid #cc4c43',
  boxShadow: '0 0 0 2px rgba(204, 76, 67, 0.25)',
}

const swatchRowStyle: CSSProperties = {
  display: 'flex',
  gap: 3,
  marginTop: 6,
}

const swatchStyle: CSSProperties = {
  display: 'block',
  width: 24,
  height: 14,
  borderRadius: 3,
  border: '1px solid rgba(0, 0, 0, 0.1)',
}

const textareaStyle: CSSProperties = {
  width: '100%',
  boxSizing: 'border-box',
  marginTop: 8,
  padding: 8,
  border: '1px solid #ddd',
  borderRadius: 8,
  font: '13px/1.4 ui-monospace, monospace',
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

    frameGlow: range(0, 1, 0.01, 'Frame'),
    frameCalm: range(0, 1, 0.01, 'Frame'),
    frameRadius: range(0, 40, 1, 'Frame'),

    speed: range(0, 3, 0.05, 'Render'),
    resolutionScale: range(0.2, 1, 0.05, 'Render'),
    grain: range(0, 1, 0.01, 'Render'),
    maxFps: range(0, 60, 5, 'Render'),

    glitch: range(0, 1, 0.01, 'Glitch'),
    glitchEvery: range(0.5, 15, 0.25, 'Glitch'),
    glitchMesh: range(0, 1, 0.01, 'Glitch'),
    glitchMeshCell: range(6, 60, 1, 'Glitch'),
    glitchPatch: range(30, 400, 5, 'Glitch'),
    glitchOpacity: range(0, 1, 0.01, 'Glitch'),

    wake: range(0, 1, 0.01, 'Wake'),
    wakeSize: range(6, 120, 1, 'Wake'),
    wakeFade: range(0.2, 6, 0.1, 'Wake'),
    wakeRipple: range(0, 80, 1, 'Wake'),
    wakeMesh: range(0, 1, 0.01, 'Wake'),
    wakeCell: range(12, 200, 1, 'Wake'),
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

/* The website's light hero with the paint glitching into the simulation underneath */
export const Glitch: Story = {
  args: { ...toArgs(LOOM_PRESETS.light, '#403f3f'), base: '#ffffff', glitch: 1, glitchEvery: 3, wake: 1 },
}

export const GlitchDark: Story = {
  args: { ...toArgs(LOOM_PRESETS.dark, '#e6e6e6'), base: '#2c2c2c', glitch: 1, glitchEvery: 3, wake: 1 },
}

const hiddenColorControls = Object.fromEntries(
  ['color1', 'color2', 'color3', 'color4', 'color5', 'color6'].map((name) => [name, { table: { disable: true } }]),
)

/* The website's light hero (white base) with the palette panel; the colour slots above are replaced by
   the panel, every other control still tunes the piece */
export const PalettePicker: Story = {
  args: { ...toArgs(LOOM_PRESETS.light, '#403f3f'), base: '#ffffff' },
  argTypes: hiddenColorControls,
  render: (args) => <Picker {...args} />,
}
