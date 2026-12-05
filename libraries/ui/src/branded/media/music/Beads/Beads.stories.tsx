import type { Meta, StoryObj } from '@storybook/react'

import { titles } from '../fixtures'
import { Beads, BeadsSkeleton } from './Beads'

const Board = () => (
  <div className="flex flex-col gap-m p-l">
    <Beads beads={[0, 3, 12, 1, 0, 7, 30, 2, 0, 5].map((value, i) => ({ id: i, value, label: titles[i % titles.length] }))} />
    <Beads label="Nothing played yet" beads={Array.from({ length: 8 }, (_, i) => ({ id: i, value: 0 }))} />
    <Beads label="All played the same" beads={Array.from({ length: 6 }, (_, i) => ({ id: i, value: 4 }))} />
    <BeadsSkeleton count={12} />
  </div>
)

const meta = {
  title: 'Branded/Music/Beads',
  component: Board,
} satisfies Meta<typeof Board>

export default meta

export const States: StoryObj<typeof meta> = {}
