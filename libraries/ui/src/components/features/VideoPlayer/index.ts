import VideoPlayer from './VideoPlayer'

export { default as VideoPlayerLayer } from './VideoPlayerLayer'
export { probeCanPlay, canPlaySource, isChromium, isMatroska } from './canPlay'
export { chaptersToVTT } from './chapters'
export { default as useVideoPlayerShortcuts } from './useVideoPlayerShortcuts'

export type { VideoPlayerProps } from './VideoPlayer'
export type { VideoPlayerLayerProps } from './VideoPlayerLayer'
export type { CanPlayVerdict } from './canPlay'
export type * from './types'

export default VideoPlayer
