import type { Meta, StoryObj } from '@storybook/react'
import { MemoryRouter } from 'react-router-dom'

import { fakeCover, releases } from '../fixtures'
import type { DiskMapBlock } from './DiskMap'
import { DiskMap } from './DiskMap'

const blocks: DiskMapBlock[] = releases.slice(0, 7).flatMap((release, r) => Array.from({ length: 6 + ((r * 5) % 9) }, (_, i): DiskMapBlock => ({
  id: `${r}-${i}`,
  groupId: `release-${r}`,
  groupLabel: release,
  label: `Track ${i + 1}`,
  bytes: (r % 3 === 0 ? 30_000_000 : 8_000_000) + ((i * 7919) % 5_000_000),
  details: ['4:12', r % 3 === 0 ? 'FLAC 1411 kbps' : 'MP3 320 kbps'],
  lossless: r % 3 === 0,
}))).concat([{ id: 'loose-1', groupId: '', groupLabel: 'Loose tracks', label: 'demo.mp3', bytes: 4_000_000 }])

const palette = ['#b4553c', '#3f6f8f', '#c7a243', '#5c7f4e', '#7d4f8a', '#2f2f2f', '#d08b6c']
const groupLinks = Object.fromEntries(releases.slice(0, 7).map((_, r) => [`release-${r}`, `/releases/${r}`]))
const groupImages = Object.fromEntries(releases.slice(0, 7).map((_, r) => [`release-${r}`, fakeCover(r * 50)]))

const Board = () => (
  <div className="flex flex-wrap gap-l p-l">
    <div className="w-[20rem]"><DiskMap blocks={blocks} palette={palette} groupLinks={groupLinks} groupImages={groupImages} /></div>
    <div className="w-[20rem]"><DiskMap blocks={blocks} palette={palette} activeGroupId="release-3" animate={false} /></div>
    <div className="w-[20rem]"><DiskMap blocks={[]} loading /></div>
    <div className="w-[20rem]"><DiskMap blocks={[]} /></div>
  </div>
)

const meta = {
  title: 'Branded/Music/Disk map',
  component: Board,
  decorators: [(Story) => <MemoryRouter><Story /></MemoryRouter>],
  parameters: { docs: { description: { component: 'Full map, one release lit, loading, and empty.' } } },
} satisfies Meta<typeof Board>

export default meta

export const States: StoryObj<typeof meta> = {}
