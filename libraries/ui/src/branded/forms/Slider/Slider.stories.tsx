import type { Meta, StoryObj } from '@storybook/react'
import { useState } from 'react'

import { Slider } from './Slider'

const meta = {
  title: 'Branded/Forms/Slider',
  component: Slider,
  args: { label: 'Volume' },
  decorators: [(Story) => <div className="flex max-w-[40ch] flex-col gap-m p-l"><Story /></div>],
} satisfies Meta<typeof Slider>

export default meta

type Story = StoryObj<typeof meta>

const clock = (seconds: number) => {
  const whole = Math.round(seconds)
  const h = Math.floor(whole / 3600)
  const m = Math.floor((whole % 3600) / 60)
  const s = String(whole % 60).padStart(2, '0')

  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`
}

export const Volume: Story = { args: { defaultValue: 60 } }

export const Empty: Story = { args: { defaultValue: 0 } }

export const Full: Story = { args: { defaultValue: 100 } }

export const Disabled: Story = { args: { defaultValue: 40, disabled: true } }

const RUNTIME = 5400

const Scrubber = () => {
  const [time, setTime] = useState(1260)

  return (
    <div className="flex flex-col gap-2xs">
      <Slider
        label="Seek"
        min={0}
        max={RUNTIME}
        step={1}
        largeStep={30}
        value={time}
        onValueChange={setTime}
        buffered={2400}
        valueText={(value) => `${clock(value)} of ${clock(RUNTIME)}`}
        preview={clock}
      />
      <p className="flex justify-between type-body-s text-text-soft">
        <span>{clock(time)}</span>
        <span>{clock(RUNTIME)}</span>
      </p>
    </div>
  )
}

/** A video's scrubber: the buffered track behind the played part, and the time under the pointer. */
export const VideoScrubber: Story = { render: () => <Scrubber /> }

export const BufferedToTheEnd: Story = { args: { label: 'Seek', max: RUNTIME, defaultValue: 4000, buffered: RUNTIME } }

/** A music player's seek bar: a hairline track whose thumb shows on hover, focus and drag. */
export const Thin: Story = { args: { label: 'Seek', variant: 'thin', max: 246, defaultValue: 80, buffered: 140, preview: clock } }

/** The player's volume: thin, and in ink rather than the accent, which marks what is playing. */
export const ThinInk: Story = { args: { variant: 'thin', tone: 'ink', defaultValue: 70 } }
