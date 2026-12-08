import { useState } from 'react'
import type { Meta, StoryObj } from '@storybook/react'
import { Button } from '@cardinalapps/branding/button'

import { Popout } from './Popout'

const Open = ({ tiles }: { tiles: number }) => {
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null)
  const [open, setOpen] = useState(true)

  return (
    <div className="p-l">
      <Button ref={setAnchor} intent="ghost" onClick={() => setOpen((was) => !was)}>Change artwork</Button>
      {anchor && (
        <Popout open={open} anchor={anchor} title="Change artwork" subtitle="Cosmos Laundromat: First Cycle" onClose={() => setOpen(false)}>
          <div className="grid grid-cols-3 gap-xs md:grid-cols-5">
            {Array.from({ length: tiles }, (_, index) => <div key={index} className="aspect-media-poster rounded-thumbnail bg-ground-low" />)}
          </div>
        </Popout>
      )}
    </div>
  )
}

const meta = {
  title: 'Branded/Shell/Popout',
  component: Open,
  args: { tiles: 10 },
} satisfies Meta<typeof Open>

export default meta

type Story = StoryObj<typeof meta>

export const Grid: Story = {}

export const Scrolling: Story = { args: { tiles: 40 } }
