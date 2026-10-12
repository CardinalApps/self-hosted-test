import { useEffect, useRef, useState } from 'react'
import type { CSSProperties, PointerEvent as ReactPointerEvent } from 'react'
import type { Meta, StoryObj } from '@storybook/react'

import Ripple, { RIPPLE_DEFAULTS } from './Ripple'
import type { RippleParams } from './RippleRenderer'

type PreviewArgs = RippleParams & {
  maxFps: number
  showCard: boolean
}

/* A stand-in for the website's product page hero: the animation fills the section and the title
   card sits over it on the left, so the piece is judged against what it has to sit behind */
const HeroScene = ({ maxFps, showCard, paused, ...params }: PreviewArgs & { paused?: boolean }) => (
  <div style={{ position: 'relative', width: '100%', height: '100vh', overflow: 'hidden', background: params.base }}>
    <Ripple params={params} maxFps={maxFps} paused={paused} />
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

type NumberKey = { [K in keyof RippleParams]: RippleParams[K] extends number ? K : never }[keyof RippleParams]
type ColorKey = { [K in keyof RippleParams]: RippleParams[K] extends string ? K : never }[keyof RippleParams]

const TUNING_COLORS: [ColorKey, string][] = [
  ['base', 'Black'],
  ['keyColor', 'Key light'],
  ['rimColor', 'Rim light'],
]

const TUNING_SLIDERS: [string, [NumberKey, string, number, number, number][]][] = [
  ['Drops', [
    ['bpm', 'Beat bpm', 30, 180, 1],
    ['beatChance', 'Beat chance', 0, 1, 0.01],
    ['rain', 'Rain /s', 0, 4, 0.01],
    ['warmup', 'Warm-up s', 0, 40, 0.5],
    ['centerX', 'Home x', 0, 1, 0.01],
    ['centerY', 'Home y', 0, 1, 0.01],
    ['spread', 'Spread', 0, 1.5, 0.01],
  ]],
  ['Liquid', [
    ['dropSize', 'Drop size', 0.002, 0.06, 0.001],
    ['dropForce', 'Drop force', 0, 4, 0.01],
    ['waveSpeed', 'Wave speed', 0.1, 0.7, 0.01],
    ['calm', 'Calm', 0, 1, 0.01],
    ['dispersion', 'Surface tension', 0, 1, 0.01],
    ['detail', 'Detail', 64, 1024, 8],
    ['relief', 'Relief', 0, 4, 0.01],
  ]],
  ['Light', [
    ['reflection', 'Reflection', 0, 3, 0.01],
    ['keyAngle', 'Key angle', 0, 360, 1],
    ['keyTilt', 'Key tilt', 0, 0.95, 0.01],
    ['keySize', 'Key size', 0.02, 1, 0.01],
    ['rimAngle', 'Rim angle', -180, 180, 1],
    ['rimTilt', 'Rim tilt', 0, 0.95, 0.01],
    ['sheen', 'Sheen', 0, 1, 0.01],
    ['vignette', 'Vignette', 0, 1, 0.01],
    ['speed', 'Overall speed', 0, 3, 0.05],
    ['grain', 'Grain', 0, 2, 0.05],
  ]],
]

const asDefaults = (params: RippleParams) => {
  const lines = (Object.keys(RIPPLE_DEFAULTS) as (keyof RippleParams)[]).map((key) => {
    const value = params[key]
    return `  ${key}: ${typeof value === 'string' ? `'${value}'` : +value.toFixed(4)},`
  })
  return `export const RIPPLE_DEFAULTS: RippleParams = {\n${lines.join('\n')}\n}\n`
}

const PANEL_KEY = 'ripple-tuning-panel'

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

/* A temporary panel for dialling the piece in, draggable by its header */
const Tuner = ({ maxFps, showCard, ...initial }: PreviewArgs) => {
  const [params, setParams] = useState<RippleParams>(initial)
  const [paused, setPaused] = useState(false)
  const [run, setRun] = useState(0)
  const [open, setOpen] = useState(true)
  const [position, setPosition] = useState<PanelPosition | null>(readPanelPosition)
  const panelRef = useRef<HTMLDivElement>(null)
  const drag = useRef<{ dx: number, dy: number } | null>(null)
  const [copied, setCopied] = useState(false)
  const [time, setTime] = useState(0)
  const clock = useRef({ start: performance.now(), pausedAt: 0 })

  useEffect(() => {
    const id = window.setInterval(() => {
      const c = clock.current
      setTime(((c.pausedAt || performance.now()) - c.start) / 1000)
    }, 100)
    return () => window.clearInterval(id)
  }, [])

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

  const set = <K extends keyof RippleParams>(key: K, value: RippleParams[K]) => setParams({ ...params, [key]: value })

  const restart = () => {
    clock.current = { start: performance.now(), pausedAt: 0 }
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

  const copy = () => {
    void navigator.clipboard.writeText(asDefaults(params)).then(() => {
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1200)
    })
  }

  return (
    <>
      <HeroScene key={run} {...params} maxFps={maxFps} showCard={showCard} paused={paused} />
      <div ref={panelRef} style={{ ...panelStyle, ...(position ? { left: position.x, top: position.y } : { right: 16, top: 16 }) }}>
        <div style={headerStyle} onPointerDown={startDrag} onPointerMove={moveDrag} onPointerUp={endDrag} onPointerCancel={endDrag}>
          <button type="button" style={panelButtonStyle} onClick={() => setOpen(!open)}>{open ? 'Hide' : 'Tune'}</button>
          <button type="button" style={panelButtonStyle} onClick={restart}>Restart</button>
          <button type="button" style={panelButtonStyle} onClick={togglePause}>{paused ? 'Play' : 'Pause'}</button>
          <span style={readoutStyle}>{(time * params.speed).toFixed(1)} s</span>
        </div>
        {open && (
          <>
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

const panelButtonStyle: CSSProperties = {
  padding: '4px 8px',
  border: '1px solid rgba(255, 255, 255, 0.2)',
  borderRadius: 6,
  background: 'rgba(255, 255, 255, 0.06)',
  color: 'inherit',
  font: 'inherit',
  cursor: 'pointer',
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
  title: 'Layout Animations/Ripple',
  component: HeroPreview,
  parameters: { layout: 'fullscreen' },
  argTypes: {
    base: { control: 'color', table: { category: 'Colour' } },
    keyColor: { control: 'color', table: { category: 'Colour' } },
    rimColor: { control: 'color', table: { category: 'Colour' } },

    bpm: range(30, 180, 1, 'Drops'),
    beatChance: range(0, 1, 0.01, 'Drops'),
    rain: range(0, 4, 0.01, 'Drops'),
    warmup: range(0, 40, 0.5, 'Drops'),
    centerX: range(0, 1, 0.01, 'Drops'),
    centerY: range(0, 1, 0.01, 'Drops'),
    spread: range(0, 1.5, 0.01, 'Drops'),

    dropSize: range(0.002, 0.06, 0.001, 'Liquid'),
    dropForce: range(0, 4, 0.01, 'Liquid'),
    waveSpeed: range(0.1, 0.7, 0.01, 'Liquid'),
    calm: range(0, 1, 0.01, 'Liquid'),
    dispersion: range(0, 1, 0.01, 'Liquid'),
    detail: range(64, 1024, 8, 'Liquid'),
    relief: range(0, 4, 0.01, 'Liquid'),

    reflection: range(0, 3, 0.01, 'Light'),
    keyAngle: range(0, 360, 1, 'Light'),
    keyTilt: range(0, 0.95, 0.01, 'Light'),
    keySize: range(0.02, 1, 0.01, 'Light'),
    rimAngle: range(-180, 180, 1, 'Light'),
    rimTilt: range(0, 0.95, 0.01, 'Light'),
    sheen: range(0, 1, 0.01, 'Light'),
    vignette: range(0, 1, 0.01, 'Light'),

    speed: range(0, 3, 0.05, 'Render'),
    grain: range(0, 2, 0.05, 'Render'),
    maxFps: range(0, 60, 5, 'Render'),
    showCard: { control: 'boolean', table: { category: 'Render' } },
  },
} satisfies Meta<typeof HeroPreview>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {
  args: { ...RIPPLE_DEFAULTS, maxFps: 0, showCard: true },
}

/* The same hero with a temporary tuning panel over its top right; the controls below only seed it */
export const Tuning: Story = {
  args: { ...RIPPLE_DEFAULTS, maxFps: 0, showCard: true },
  render: (args) => <Tuner {...args} />,
}
