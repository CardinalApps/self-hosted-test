import VideoPlayer from './VideoPlayer'

export { default as PipLayer } from './PipLayer'
export { probeCanPlay, canPlaySource, isChromium, isMatroska } from './canPlay'
export { chaptersToVTT } from './chapters'
export { formatTime } from './formatTime'

export type { VideoPlayerProps } from './VideoPlayer'
export type { CanPlayVerdict } from './canPlay'
export type * from './types'

export default VideoPlayer
