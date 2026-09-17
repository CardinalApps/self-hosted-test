import type { VideoSource } from '../types'

/* Two generated test patterns, served out of the Storybook static directory. They are deliberately
   tiny and deliberately dull; what the stories are looking at is the chrome around them. */
export const sampleFeature: VideoSource = {
  videoId: 'sample-feature',
  queueItemId: 'queue-item-1',
  src: '/sample/video/feature.mp4',
  mimeType: 'video/mp4',
  codecString: 'avc1.4d400c,mp4a.40.2',
  title: 'The Counting Reel',
  subtitle: '2026 · Feature',
  durationSeconds: 90,
  poster: '/sample/video/feature-poster.jpg',
  subtitles: [],
  chapters: [],
}

export const sampleExtra: VideoSource = {
  videoId: 'sample-extra',
  queueItemId: 'queue-item-2',
  src: '/sample/video/extra.mp4',
  mimeType: 'video/mp4',
  codecString: 'avc1.4d400c,mp4a.40.2',
  title: 'Colour Bars',
  subtitle: 'Extra · Behind the scenes',
  durationSeconds: 20,
  subtitles: [],
  chapters: [],
}

export const sampleChapters = [
  { startMs: 0, title: 'Cold open' },
  { startMs: 10000, title: 'The bars drift' },
  { startMs: 30000, title: 'The tone holds' },
  { startMs: 60000, title: 'And then it stops' },
]

export const sampleSubtitles: VideoSource['subtitles'] = [
  {
    id: 'sub-en',
    label: 'English',
    language: 'en',
    src: '/sample/video/feature.en.vtt',
    kind: 'external',
    isDefault: true,
  },
  {
    id: 'sub-fr',
    label: 'Francais',
    language: 'fr',
    src: '/sample/video/feature.fr.vtt',
    kind: 'external',
  },
  {
    id: 'sub-embedded-en-sdh',
    label: 'English (SDH)',
    language: 'en',
    kind: 'embedded',
    isHearingImpaired: true,
  },
  {
    id: 'sub-embedded-forced',
    label: 'English (forced)',
    language: 'en',
    kind: 'embedded',
    isForced: true,
  },
]

// A file the browser has no decoder for, which is what the transcoding notice is there to catch
export const sampleUnplayable: VideoSource = {
  videoId: 'sample-unplayable',
  src: '/sample/video/feature.mp4',
  mimeType: 'video/mp4',
  codecString: 'dts',
  title: 'Remux With DTS Audio',
  subtitle: '2026 · Feature',
  durationSeconds: 90,
  subtitles: [],
  chapters: [],
}

export default [sampleFeature, sampleExtra]
