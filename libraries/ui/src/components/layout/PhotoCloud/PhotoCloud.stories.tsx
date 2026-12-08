import type { Meta, StoryObj } from '@storybook/react'

import PhotoCloud, { photoCloudHeightFor } from './PhotoCloud'
import type { PhotoCloudImage } from './PhotoCloud'

/* The seeds the website's product pages use, so a pile here is exactly the pile that page gets
   at the same count */
const SEEDS = ['cardinal-media-server', 'cardinal-music', 'cardinal-photos', 'cardinal-cinema']

const VIEWPORTS = {
  'Desktop 1440 x 900': { width: 1360, viewportHeight: 900 },
  'Laptop 1280 x 720': { width: 1250, viewportHeight: 720 },
  'Phone 390 x 844': { width: 360, viewportHeight: 844 },
}

type Viewport = keyof typeof VIEWPORTS

const CAPTIONS = [
  'A quick overview of your server, apps, and active users.',
  'Watch indexing progress across your libraries in real time.',
  'Track background jobs like thumbnail generation.',
  'Browse your media folders and choose what to include.',
  'Manage local and cloud accounts from one place.',
  'Fine-grained roles and capabilities control what each user can do.',
  'Customize colors, glass effects, and spacing.',
]

// A stand-in app screenshot, numbered and tinted so every frame is easy to tell apart
const placeholder = (n: number) => {
  const hue = (n * 47) % 360
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360" viewBox="0 0 640 360">
    <rect width="640" height="360" fill="hsl(${hue} 30% 96%)"/>
    <rect width="640" height="34" fill="hsl(${hue} 25% 99%)"/>
    <rect x="0" y="34" width="120" height="326" fill="hsl(${hue} 25% 92%)"/>
    ${[0, 1, 2, 3, 4].map((i) => `<rect x="16" y="${56 + i * 26}" width="${70 - i * 6}" height="10" rx="5" fill="hsl(${hue} 20% 80%)"/>`).join('')}
    <rect x="144" y="58" width="220" height="130" rx="10" fill="#ffffff"/>
    <rect x="380" y="58" width="236" height="130" rx="10" fill="#ffffff"/>
    <rect x="144" y="204" width="472" height="132" rx="10" fill="#ffffff"/>
    <text x="490" y="300" font-family="sans-serif" font-size="96" font-weight="900" fill="hsl(${hue} 60% 45%)" text-anchor="middle">${n}</text>
  </svg>`
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

const picturesFor = (count: number): PhotoCloudImage[] => Array.from({ length: count }, (_, i) => ({
  thumb: placeholder(i + 1),
  full: placeholder(i + 1),
  title: `Screenshot ${i + 1}`,
  caption: CAPTIONS[i % CAPTIONS.length],
}))

type PilesArgs = {
  seed: string,
  viewport: Viewport,
  from: number,
  to: number,
  zoom: number,
  still: boolean,
}

/* Every pile size side by side, each at the size the website really renders it and scaled down to
   fit, so a bad arrangement for any count stands out */
const Piles = ({ seed, viewport, from, to, zoom, still }: PilesArgs) => {
  const { width, viewportHeight } = VIEWPORTS[viewport]
  const counts = Array.from({ length: Math.max(0, to - from + 1) }, (_, i) => from + i)
  return (
    <div style={{ padding: 24, display: 'flex', flexWrap: 'wrap', gap: 24, alignItems: 'flex-start' }}>
      {counts.map((count) => {
        const height = photoCloudHeightFor(width, count, viewportHeight)
        return (
          <figure key={`${seed}-${viewport}-${count}`} style={{ margin: 0 }}>
            <figcaption style={{ marginBottom: 8, fontSize: 13, fontWeight: 700, color: 'var(--text-color-2)' }}>
              {count} {count === 1 ? 'picture' : 'pictures'} · {width} x {height}
            </figcaption>
            <div
              style={{
                width: width * zoom,
                height: height * zoom,
                overflow: 'hidden',
                borderRadius: 6,
                outline: '1px solid var(--border-color-2)',
                background: 'var(--bg-1)',
                pointerEvents: 'none',
              }}
            >
              <div style={{ width, height, transform: `scale(${zoom})`, transformOrigin: '0 0' }}>
                <PhotoCloud images={picturesFor(count)} seed={seed} height={height} still={still} />
              </div>
            </div>
          </figure>
        )
      })}
    </div>
  )
}

type PlaygroundArgs = {
  seed: string,
  count: number,
  still: boolean,
}

// One full-size cloud to hover, open and step through
const Playground = ({ seed, count, still }: PlaygroundArgs) => (
  <div style={{ maxWidth: 1360, margin: '0 auto', padding: '60px 15px' }}>
    <PhotoCloud key={`${seed}-${count}`} images={picturesFor(count)} seed={seed} still={still} />
  </div>
)

const meta = {
  title: 'Layout/Photo Cloud',
  component: Piles,
  parameters: { layout: 'fullscreen' },
  argTypes: {
    seed: { control: 'select', options: SEEDS },
    viewport: { control: 'select', options: Object.keys(VIEWPORTS) },
    from: { control: { type: 'range', min: 1, max: 40, step: 1 } },
    to: { control: { type: 'range', min: 1, max: 40, step: 1 } },
    zoom: { control: { type: 'range', min: 0.15, max: 1, step: 0.05 } },
    still: { control: 'boolean' },
  },
} satisfies Meta<typeof Piles>

export default meta
type Story = StoryObj<typeof meta>

export const EveryPile: Story = {
  args: {
    seed: SEEDS[0],
    viewport: 'Desktop 1440 x 900',
    from: 1,
    to: 24,
    zoom: 0.3,
    still: true,
  },
}

export const EveryPileOnAPhone: Story = {
  args: {
    seed: SEEDS[0],
    viewport: 'Phone 390 x 844',
    from: 1,
    to: 24,
    zoom: 0.5,
    still: true,
  },
}

export const Interactive: StoryObj<typeof Playground> = {
  render: (args) => <Playground {...args} />,
  args: {
    seed: SEEDS[0],
    count: 7,
    still: false,
  },
  argTypes: {
    seed: { control: 'select', options: SEEDS },
    count: { control: { type: 'range', min: 1, max: 40, step: 1 } },
    still: { control: 'boolean' },
  },
}
