import { useEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties, PointerEvent as ReactPointerEvent } from 'react'
import type { Meta, StoryObj } from '@storybook/react'

import Murmuration, { MURMURATION_DEFAULTS } from './Murmuration'
import type { MurmurationParams } from './MurmurationRenderer'
import { ARC_SECTIONS, ArcSection, SongArc } from './songArc'

type PreviewArgs = MurmurationParams & {
  maxFps: number
  showCard: boolean
}

type SceneProps = PreviewArgs & {
  paused?: boolean
  timeOffset?: number
}

/* A stand-in for the website's product page hero: the animation fills the section and the title
   card sits over it on the left, so the piece is judged against what it has to sit behind */
const HeroScene = ({ maxFps, showCard, paused, timeOffset, ...params }: SceneProps) => (
  <div style={{ position: 'relative', width: '100%', height: '100vh', overflow: 'hidden', background: params.skyTop }}>
    <Murmuration params={params} maxFps={maxFps} paused={paused} timeOffset={timeOffset} />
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

type NumberKey = { [K in keyof MurmurationParams]: MurmurationParams[K] extends number ? K : never }[keyof MurmurationParams]
type ColorKey = { [K in keyof MurmurationParams]: MurmurationParams[K] extends string ? K : never }[keyof MurmurationParams]

const TUNING_COLORS: [ColorKey, string][] = [
  ['skyTop', 'Far water'],
  ['skyBottom', 'Near water'],
  ['waterColor', 'Water sheen'],
  ['verseColor', 'Verse'],
  ['buildColor', 'Build'],
  ['hookColor', 'Hook'],
  ['accentColor', 'Leader'],
]

const TUNING_SLIDERS: [string, [NumberKey, string, number, number, number][]][] = [
  ['Leader', [
    ['leaderSpeed', 'Speed', 0.3, 3, 0.05],
    ['leaderRange', 'Range', 0, 1, 0.01],
    ['daring', 'Daring', 0, 2, 0.01],
    ['dipRate', 'Dips', 0, 2, 0.01],
    ['dipDepth', 'Dip height', 0, 2, 0.01],
    ['leaderSize', 'Size', 0.5, 5, 0.05],
    ['leaderGlow', 'Glow', 0, 2, 0.01],
  ]],
  ['Following', [
    ['lagMean', 'Lag s', 0.2, 4, 0.05],
    ['lagSpread', 'Lag spread s', 0, 2.5, 0.05],
    ['smoothing', 'Smoothing', 0, 2, 0.01],
    ['wind', 'Wind', 0, 3, 0.01],
    ['coupling', 'Coupling', 0, 1, 0.01],
    ['breakaway', 'Breakaway', 0, 1, 0.01],
    ['burstSize', 'Burst size', 0, 3, 0.01],
  ]],
  ['Motion', [
    ['speed', 'Overall speed', 0, 3, 0.05],
    ['drift', 'Flock drift', 0, 4, 0.05],
    ['fold', 'Fold / twist', 0, 2, 0.01],
    ['thickness', 'Thickness', 0, 0.6, 0.005],
    ['tightness', 'Build tightening', 0, 0.8, 0.01],
    ['surgeSize', 'Hook wave size', 0, 2, 0.01],
    ['agitation', 'Agitation strength', 0, 2, 0.01],
    ['agitationSpeed', 'Agitation speed', 0.2, 6, 0.05],
  ]],
  ['Birds', [
    ['count', 'Count', 1000, 150000, 1000],
    ['pointSize', 'Point size', 0.2, 3, 0.05],
    ['brightness', 'Brightness', 0, 4, 0.05],
    ['flockSize', 'Flock size', 0.2, 2.5, 0.01],
    ['centerX', 'Home x', 0, 1, 0.01],
    ['centerY', 'Home y', 0, 1, 0.01],
    ['vignette', 'Vignette', 0, 1, 0.01],
  ]],
  ['Water', [
    ['nightVisibility', 'Night visibility', 0, 1, 0.01],
    ['rippleStrength', 'Ripple strength', 0, 3, 0.01],
    ['rippleRate', 'Ripples/s verse', 0, 3, 0.05],
    ['hookRippleRate', 'Ripples/s hook', 0, 10, 0.1],
    ['rippleSpeed', 'Ripple speed', 0.01, 0.5, 0.005],
    ['rippleSize', 'Ripple size', 0.005, 0.12, 0.001],
    ['satin', 'Satin', 0, 2, 0.01],
    ['reflection', 'Reflection', 0, 2, 0.01],
    ['illumination', 'Illumination', 0, 3, 0.01],
    ['illuminationFalloff', 'Light reach', 0.05, 2, 0.01],
  ]],
  ['Song', [
    ['verseLength', 'Verse s', 2, 40, 0.5],
    ['buildLength', 'Build s', 1, 20, 0.5],
    ['hookLength', 'Hook s', 1, 20, 0.5],
    ['settleLength', 'Settle s', 1, 20, 0.5],
    ['variation', 'Variation', 0, 1, 0.01],
  ]],
]

const asDefaults = (params: MurmurationParams) => {
  const lines = (Object.keys(MURMURATION_DEFAULTS) as (keyof MurmurationParams)[]).map((key) => {
    const value = params[key]
    return `  ${key}: ${typeof value === 'string' ? `'${value}'` : +value.toFixed(4)},`
  })
  return `export const MURMURATION_DEFAULTS: MurmurationParams = {\n${lines.join('\n')}\n}\n`
}

const PANEL_KEY = 'murmuration-tuning-panel'

type PanelPosition = { x: number, y: number }

// Where the panel was last left; a dev convenience, so any storage failure just puts it back in the corner
const readPanelPosition = (): PanelPosition | null => {
  try {
    const saved = JSON.parse(window.localStorage.getItem(PANEL_KEY) ?? 'null') as PanelPosition | null
    return saved && typeof saved.x === 'number' && typeof saved.y === 'number' ? saved : null
  } catch {
    return null
  }
}

const savePanelPosition = (position: PanelPosition) => {
  try {
    window.localStorage.setItem(PANEL_KEY, JSON.stringify(position))
  } catch {
    // Storage can be blocked; the panel still drags, it just won't be remembered
  }
}

/* A temporary panel for dialling the piece in: every colour, the motion and song lengths, and a transport that
   jumps straight to any part of the song. The clock here mirrors the component's, so the readout and the jumps
   line up with what is on screen */
const Tuner = ({ maxFps, showCard, ...initial }: PreviewArgs) => {
  const [params, setParams] = useState<MurmurationParams>(initial)
  const [paused, setPaused] = useState(false)
  const [offset, setOffset] = useState(0)
  const [run, setRun] = useState(0)
  const [open, setOpen] = useState(true)
  const [position, setPosition] = useState<PanelPosition | null>(readPanelPosition)
  const panelRef = useRef<HTMLDivElement>(null)
  const drag = useRef<{ dx: number, dy: number } | null>(null)
  const [copied, setCopied] = useState(false)
  const [readout, setReadout] = useState({ time: 0, section: 'verse' as ArcSection, progress: 0, cycle: 0 })
  const clock = useRef({ start: performance.now(), pausedAt: 0 })
  const arc = useMemo(() => new SongArc(), [])
  const live = useRef({ params, offset })
  live.current = { params, offset }

  const elapsed = () => ((clock.current.pausedAt || performance.now()) - clock.current.start) / 1000

  useEffect(() => {
    const id = window.setInterval(() => {
      const { params: p, offset: o } = live.current
      const time = (elapsed() + o) * p.speed
      const state = arc.at(time, p)
      setReadout({ time, section: state.section, progress: state.progress, cycle: state.cycle })
    }, 100)
    return () => window.clearInterval(id)
  }, [arc])

  // Keeps the whole panel inside the preview
  const clampPosition = (p: PanelPosition): PanelPosition => {
    const el = panelRef.current
    const w = el?.offsetWidth ?? 300
    const h = el?.offsetHeight ?? 40
    return {
      x: Math.min(Math.max(0, p.x), Math.max(0, window.innerWidth - w)),
      y: Math.min(Math.max(0, p.y), Math.max(0, window.innerHeight - h)),
    }
  }

  useEffect(() => {
    const reclamp = () => setPosition((p) => (p ? clampPosition(p) : p))
    reclamp()
    window.addEventListener('resize', reclamp)
    return () => window.removeEventListener('resize', reclamp)
  }, [open])

  // The panel is dragged by its header; the buttons in it still click
  const startDrag = (e: ReactPointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button') || !panelRef.current) {
      return
    }
    const rect = panelRef.current.getBoundingClientRect()
    drag.current = { dx: e.clientX - rect.left, dy: e.clientY - rect.top }
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  const moveDrag = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (drag.current) {
      setPosition(clampPosition({ x: e.clientX - drag.current.dx, y: e.clientY - drag.current.dy }))
    }
  }
  const endDrag = () => {
    if (drag.current && position) {
      savePanelPosition(position)
    }
    drag.current = null
  }

  const set = <K extends keyof MurmurationParams>(key: K, value: MurmurationParams[K]) => setParams({ ...params, [key]: value })

  const restart = () => {
    clock.current = { start: performance.now(), pausedAt: 0 }
    setOffset(0)
    setPaused(false)
    setRun((n) => n + 1)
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

  // Moves the clock on to the next start of a section; the component keeps running, it just reads a later time
  const jump = (section: ArcSection) => {
    const speed = Math.max(0.01, params.speed)
    const now = (elapsed() + offset) * speed
    const target = arc.nextStart(now, section, params)
    setOffset(target / speed - elapsed() + 0.01)
  }

  const copy = () => {
    void navigator.clipboard.writeText(asDefaults(params)).then(() => {
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1200)
    })
  }

  return (
    <>
      <HeroScene key={run} {...params} maxFps={maxFps} showCard={showCard} paused={paused} timeOffset={offset} />
      <div ref={panelRef} style={{ ...panelStyle, ...(position ? { left: position.x, top: position.y } : { right: 16, top: 16 }) }}>
        <div style={headerStyle} onPointerDown={startDrag} onPointerMove={moveDrag} onPointerUp={endDrag} onPointerCancel={endDrag}>
          <button type="button" style={panelButtonStyle} onClick={() => setOpen(!open)}>{open ? 'Hide' : 'Tune'}</button>
          <button type="button" style={panelButtonStyle} onClick={restart}>Restart</button>
          <button type="button" style={panelButtonStyle} onClick={togglePause}>{paused ? 'Play' : 'Pause'}</button>
          <span style={readoutStyle}>
            {readout.section} {Math.round(readout.progress * 100)}% · {readout.time.toFixed(1)} s
          </span>
        </div>
        {open && (
          <>
            <div style={rowStyle}>
              {ARC_SECTIONS.map((section) => (
                <button
                  key={section}
                  type="button"
                  style={{ ...panelButtonStyle, ...(readout.section === section ? activeButtonStyle : null) }}
                  onClick={() => jump(section)}
                >
                  {section}
                </button>
              ))}
            </div>
            <div style={swatchGridStyle}>
              {TUNING_COLORS.map(([key, label]) => (
                <label key={key} style={swatchLabelStyle}>
                  <input type="color" style={swatchInputStyle} value={params[key]} onChange={(e) => set(key, e.target.value)} />
                  {label}
                </label>
              ))}
            </div>
            {TUNING_SLIDERS.map(([group, sliders]) => (
              <div key={group}>
                <div style={groupStyle}>{group}</div>
                {sliders.map(([key, label, min, max, step]) => (
                  <label key={key} style={sliderRowStyle}>
                    <span>{label}</span>
                    <input
                      type="range"
                      min={min}
                      max={max}
                      step={step}
                      value={params[key]}
                      style={{ width: '100%' }}
                      onChange={(e) => set(key, +e.target.value)}
                    />
                    <span style={valueStyle}>{params[key]}</span>
                  </label>
                ))}
              </div>
            ))}
            <button type="button" style={{ ...panelButtonStyle, width: '100%', marginTop: 10 }} onClick={copy}>
              {copied ? 'Copied' : 'Copy params'}
            </button>
          </>
        )}
      </div>
    </>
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

const panelStyle: CSSProperties = {
  position: 'fixed',
  width: 300,
  maxHeight: 'calc(100% - 32px)',
  overflow: 'auto',
  boxSizing: 'border-box',
  padding: 10,
  borderRadius: 10,
  border: '1px solid rgba(255, 255, 255, 0.14)',
  background: 'rgba(10, 12, 24, 0.82)',
  backdropFilter: 'blur(6px)',
  color: '#e6e8f2',
  font: '12px/1.35 system-ui, sans-serif',
}

const headerStyle: CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  gap: 6,
  alignItems: 'center',
  margin: '-10px -10px 8px',
  padding: '10px 10px 6px',
  cursor: 'grab',
  touchAction: 'none',
  userSelect: 'none',
}

const rowStyle: CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  gap: 6,
  alignItems: 'center',
  marginBottom: 8,
}

const panelButtonStyle: CSSProperties = {
  padding: '4px 8px',
  border: '1px solid rgba(255, 255, 255, 0.2)',
  borderRadius: 6,
  background: 'rgba(255, 255, 255, 0.06)',
  color: 'inherit',
  font: 'inherit',
  cursor: 'pointer',
}

const activeButtonStyle: CSSProperties = {
  borderColor: '#cc4c43',
  background: 'rgba(204, 76, 67, 0.25)',
}

const readoutStyle: CSSProperties = {
  marginLeft: 'auto',
  fontVariantNumeric: 'tabular-nums',
  fontWeight: 600,
}

const swatchGridStyle: CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(3, 1fr)',
  gap: 6,
  marginBottom: 6,
}

const swatchLabelStyle: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: 5,
}

const swatchInputStyle: CSSProperties = {
  width: 26,
  height: 20,
  padding: 0,
  border: 'none',
  background: 'none',
  cursor: 'pointer',
}

const groupStyle: CSSProperties = {
  margin: '8px 0 2px',
  color: '#9aa0b8',
  fontSize: 11,
  fontWeight: 700,
  textTransform: 'uppercase',
  letterSpacing: '0.06em',
}

const sliderRowStyle: CSSProperties = {
  display: 'grid',
  gridTemplateColumns: '104px 1fr 44px',
  gap: 6,
  alignItems: 'center',
}

const valueStyle: CSSProperties = {
  textAlign: 'right',
  fontVariantNumeric: 'tabular-nums',
}

const range = (min: number, max: number, step: number, category: string) => ({
  control: { type: 'range' as const, min, max, step },
  table: { category },
})

const meta = {
  title: 'Layout Animations/Murmuration',
  component: HeroPreview,
  parameters: { layout: 'fullscreen' },
  argTypes: {
    skyTop: { control: 'color', table: { category: 'Water' } },
    skyBottom: { control: 'color', table: { category: 'Water' } },
    waterColor: { control: 'color', table: { category: 'Water' } },
    nightVisibility: range(0, 1, 0.01, 'Water'),
    rippleStrength: range(0, 3, 0.01, 'Water'),
    rippleRate: range(0, 3, 0.05, 'Water'),
    hookRippleRate: range(0, 10, 0.1, 'Water'),
    rippleSpeed: range(0.01, 0.5, 0.005, 'Water'),
    rippleSize: range(0.005, 0.12, 0.001, 'Water'),
    satin: range(0, 2, 0.01, 'Water'),
    reflection: range(0, 2, 0.01, 'Water'),
    illumination: range(0, 3, 0.01, 'Water'),
    illuminationFalloff: range(0.05, 2, 0.01, 'Water'),
    vignette: range(0, 1, 0.01, 'Water'),

    leaderSpeed: range(0.3, 3, 0.05, 'Leader'),
    leaderRange: range(0, 1, 0.01, 'Leader'),
    daring: range(0, 2, 0.01, 'Leader'),
    dipRate: range(0, 2, 0.01, 'Leader'),
    dipDepth: range(0, 2, 0.01, 'Leader'),
    leaderSize: range(0.5, 5, 0.05, 'Leader'),
    leaderGlow: range(0, 2, 0.01, 'Leader'),

    lagMean: range(0.2, 4, 0.05, 'Following'),
    lagSpread: range(0, 2.5, 0.05, 'Following'),
    smoothing: range(0, 2, 0.01, 'Following'),
    wind: range(0, 3, 0.01, 'Following'),
    coupling: range(0, 1, 0.01, 'Following'),
    breakaway: range(0, 1, 0.01, 'Following'),
    burstSize: range(0, 3, 0.01, 'Following'),

    count: range(1000, 150000, 1000, 'Flock'),
    pointSize: range(0.2, 3, 0.05, 'Flock'),
    brightness: range(0, 4, 0.05, 'Flock'),
    flockSize: range(0.2, 2.5, 0.01, 'Flock'),
    centerX: range(0, 1, 0.01, 'Leader'),
    centerY: range(0, 1, 0.01, 'Leader'),
    thickness: range(0, 0.6, 0.005, 'Flock'),
    fold: range(0, 2, 0.01, 'Flock'),
    drift: range(0, 4, 0.05, 'Flock'),

    verseLength: range(2, 40, 0.5, 'Song'),
    buildLength: range(1, 20, 0.5, 'Song'),
    hookLength: range(1, 20, 0.5, 'Song'),
    settleLength: range(1, 20, 0.5, 'Song'),
    variation: range(0, 1, 0.01, 'Song'),
    tightness: range(0, 0.8, 0.01, 'Song'),
    surgeSize: range(0, 2, 0.01, 'Song'),
    agitation: range(0, 2, 0.01, 'Song'),
    agitationSpeed: range(0.2, 6, 0.05, 'Song'),

    verseColor: { control: 'color', table: { category: 'Colour' } },
    buildColor: { control: 'color', table: { category: 'Colour' } },
    hookColor: { control: 'color', table: { category: 'Colour' } },
    accentColor: { control: 'color', table: { category: 'Colour' } },

    speed: range(0, 3, 0.05, 'Render'),
    grain: range(0, 2, 0.05, 'Render'),
    maxFps: range(0, 60, 5, 'Render'),
    showCard: { control: 'boolean', table: { category: 'Render' } },
  },
} satisfies Meta<typeof HeroPreview>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {
  args: { ...MURMURATION_DEFAULTS, maxFps: 0, showCard: true },
}

/* The same hero with a temporary tuning panel over its top right; the controls below only seed it */
export const Tuning: Story = {
  args: { ...MURMURATION_DEFAULTS, maxFps: 0, showCard: true },
  render: (args) => <Tuner {...args} />,
}
