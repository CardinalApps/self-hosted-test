import type { Meta, StoryObj } from '@storybook/react'
import { useState } from 'react'

import { PauseAfterChip } from '../PauseAfterChip'
import { PlayerError } from '../PlayerError'
import { SubtitleView } from '../SubtitleView'
import { UpNext } from '../UpNext'
import { PlayerChrome } from './PlayerChrome'
import { PlayerSpinner } from './PlayerSpinner'
import type { PlayerChromeProps } from './PlayerChrome'

const Frame = ({ children }: { children: React.ReactNode }) => (
  <div className="relative isolate h-[min(100vh,56.25vw)] min-h-[24rem] w-full overflow-hidden bg-ground-low text-text">
    <div aria-hidden="true" className="absolute inset-0 bg-[radial-gradient(ellipse_60%_50%_at_40%_40%,color-mix(in_oklab,var(--cb-color-glow)_30%,transparent),transparent_70%)]" />
    {children}
  </div>
)

const Live = (props: Partial<PlayerChromeProps>) => {
  const [paused, setPaused] = useState(props.paused ?? true)
  const [position, setPosition] = useState(props.position ?? 14)
  const [volume, setVolume] = useState(0.8)
  const [muted, setMuted] = useState(false)

  return (
    <Frame>
      <PlayerChrome
        title="Wing It!"
        duration={237}
        buffered={120}
        shown
        onClose={() => {}}
        onOptions={() => {}}
        onFullscreen={() => {}}
        {...props}
        paused={paused}
        position={position}
        onSeek={setPosition}
        onSkip={(seconds) => setPosition((at) => Math.max(0, Math.min(237, at + seconds)))}
        onTogglePlay={() => setPaused(!paused)}
        volume={volume}
        muted={muted}
        onVolume={setVolume}
        onToggleMute={() => setMuted(!muted)}
      />
    </Frame>
  )
}

const meta = {
  title: 'Branded/Players/PlayerChrome',
  component: Live,
  parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof Live>

export default meta

type Story = StoryObj<typeof meta>

export const Paused: Story = {}

export const Episode: Story = { args: { title: 'Lighthouse Keepers', subtitle: 'S1E3 · The Lamp', paused: false, position: 1205 } }

export const LongTitle: Story = {
  args: { title: 'The Extraordinarily Long-Winded Tale of a Projectionist Who Never Quite Finished Threading the Reel', duration: 5400, position: 3790 },
}

export const Hidden: Story = { args: { shown: false, paused: false } }

const upNext = (
  <UpNext seconds={8} subtitle="S1E4 · Storm" onPlayNow={() => {}} onPauseAfter={() => {}} onKeepWatching={() => {}} />
)

export const WithUpNext: Story = { args: { shown: false, paused: false, aside: upNext } }

export const WithPauseAfter: Story = { args: { title: 'Lighthouse Keepers', subtitle: 'S1E3 · The Lamp', aside: <PauseAfterChip /> } }

export const WithSubtitles: Story = { args: { paused: false, captions: <SubtitleView cues={['Two lines here,', 'and the second.']} /> } }

export const Loading: Story = { render: () => <Frame><PlayerSpinner /></Frame> }

export const Error: Story = {
  render: () => (
    <Frame>
      <PlayerError
        title="The Media Server couldn't send this video"
        body="It answered 400 for Dook Opens a Shop."
        onRetry={() => {}}
        onClose={() => {}}
      />
    </Frame>
  ),
}
