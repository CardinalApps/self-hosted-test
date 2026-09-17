import { useEffect } from 'react'
import type { Meta, StoryObj } from '@storybook/react'

import { useAppDispatch } from '../../../hooks/useAppDispatch'
import { videoPlayerActions } from '../../../store/slices/videoPlayer'
import { LAYER_MODE } from '../../../store/slices/videoPlayer/constants'
import type { LayerMode } from '../../../store/slices/videoPlayer/constants'

import VideoPlayer from './VideoPlayer'
import VideoPlayerLayer from './VideoPlayerLayer'
import {
  sampleChapters,
  sampleExtra,
  sampleFeature,
  sampleSubtitles,
  sampleUnplayable,
} from './data/sampleVideoSources'

import type { VideoSource } from './types'

type StoryArgs = {
  sources: VideoSource[],
  layerMode: LayerMode,
  autoplay: boolean,
  inLayer: boolean,
}

/* The player reads the real store, so a story is a dispatch and a mount. Closing on the way out
   stops one story's film following you into the next one. */
const StoryStage = ({ sources, layerMode, autoplay, inLayer }: StoryArgs) => {
  const dispatch = useAppDispatch()

  useEffect(() => {
    dispatch(videoPlayerActions.loadSources({ sources, autoplay }))
    dispatch(videoPlayerActions.setLayerMode(layerMode))
    dispatch(videoPlayerActions.setMuted(true))

    return () => {
      dispatch(videoPlayerActions.close())
    }
  }, [dispatch, sources, layerMode, autoplay])

  if (inLayer) {
    return <VideoPlayerLayer onProgress={(report) => console.log('progress', report)} />
  }

  return (
    <div style={{ maxWidth: '760px' }}>
      <VideoPlayer onProgress={(report) => console.log('progress', report)} />
    </div>
  )
}

const meta = {
  title: 'Feature/VideoPlayer',
  component: StoryStage,
  args: {
    sources: [sampleFeature, sampleExtra],
    layerMode: LAYER_MODE.PIP,
    autoplay: false,
    inLayer: false,
  },
} satisfies Meta<typeof StoryStage>

type Story = StoryObj<typeof meta>

export const TwoSources: Story = {}

export const FloatingLayer: Story = {
  args: {
    inLayer: true,
    layerMode: LAYER_MODE.PIP,
  },
}

export const Expanded: Story = {
  args: {
    inLayer: true,
    layerMode: LAYER_MODE.EXPANDED,
  },
}

export const ChaptersAndSubtitles: Story = {
  args: {
    sources: [{ ...sampleFeature, chapters: sampleChapters, subtitles: sampleSubtitles }],
  },
}

export const NeedsTranscoding: Story = {
  args: {
    sources: [sampleUnplayable],
  },
}

export default meta
