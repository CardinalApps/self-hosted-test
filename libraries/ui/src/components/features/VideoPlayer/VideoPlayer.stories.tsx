import { useEffect } from 'react'
import type { Meta, StoryObj } from '@storybook/react'

import { useAppDispatch } from '../../../hooks/useAppDispatch'
import useVideoDriver from '../../../hooks/useVideoDriver'
import { settingsActions } from '../../../store/slices/settings'
import { videoActions } from '../../../store/slices/video'

import PipLayer from './PipLayer'
import {
  sampleChapters,
  sampleExtra,
  sampleFeature,
  sampleSubtitles,
  sampleUnplayable,
} from './data/sampleVideoSources'

import type { VideoSource } from './types'

type StoryArgs = {
  // One entry per window; each is the run of sources that window plays
  windows: VideoSource[][],
  maxPlayers: number,
  maxPlaying: number,
  freeform: boolean,
}

/* The players read the real store and the real driver plays them, so a story is a dispatch and a
   mount. Stories open their players directly rather than through playVideos, which would ask a
   Media Server for a queue. Every player starts muted. */
const StoryStage = ({ windows, maxPlayers, maxPlaying, freeform }: StoryArgs) => {
  const dispatch = useAppDispatch()

  useVideoDriver()

  useEffect(() => {
    dispatch(settingsActions.set({ key: 'max_concurrent_video_players', value: maxPlayers }))
    dispatch(settingsActions.set({ key: 'max_concurrent_playing_video_players', value: maxPlaying }))
    dispatch(settingsActions.set({ key: 'freeform_pip', value: freeform }))

    windows.forEach((sources, index) => {
      const playerId = `story-player-${index + 1}`

      dispatch(videoActions.open({ playerId, queueId: null, sources, autoplay: false }))
      dispatch(videoActions.setMuted({ playerId, muted: true }))
    })

    return () => {
      dispatch(videoActions.closeAll())
    }
  }, [dispatch, windows, maxPlayers, maxPlaying, freeform])

  return (
    <div style={{ height: '100vh' }}>
      <PipLayer />
    </div>
  )
}

const meta = {
  title: 'Feature/VideoPlayer',
  component: StoryStage,
  parameters: { layout: 'fullscreen' },
  args: {
    windows: [[sampleFeature, sampleExtra]],
    maxPlayers: 1,
    maxPlaying: 1,
    freeform: false,
  },
} satisfies Meta<typeof StoryStage>

type Story = StoryObj<typeof meta>

export const OneWindow: Story = {}

export const FourWindows: Story = {
  args: {
    windows: [[sampleFeature], [sampleExtra], [sampleFeature], [sampleExtra]],
    maxPlayers: 4,
    maxPlaying: 2,
  },
}

export const Freeform: Story = {
  args: {
    windows: [[sampleFeature], [sampleExtra]],
    maxPlayers: 2,
    freeform: true,
  },
}

export const ChaptersAndSubtitles: Story = {
  args: {
    windows: [[{ ...sampleFeature, chapters: sampleChapters, subtitles: sampleSubtitles }]],
  },
}

export const NeedsTranscoding: Story = {
  args: {
    windows: [[sampleUnplayable]],
  },
}

export default meta
