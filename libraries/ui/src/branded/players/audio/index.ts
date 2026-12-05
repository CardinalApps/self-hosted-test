/*
  The players/audio barrel. Lanes add exports here; reach a piece as `@cardinalapps/ui/players/audio`
  or its own folder, `@cardinalapps/ui/players/audio/<Name>` (each folder with an index.ts), through
  ui's exports map. PlayerBar and PlaybackSidebar are stand-ins the shell mounts until the player
  lanes fill them.
*/
export { PlayerBar } from './PlayerBar'
export { Transport } from './Transport'
export { Scrubber } from './Scrubber'
export { VolumeControl } from './VolumeControl'
export { SpeedControl } from './SpeedControl'
export { RepeatControl } from './RepeatControl'
export { NowPlaying } from './NowPlaying'
export { PlayerButton } from './PlayerButton'
export { PlaybackSidebar } from './PlaybackSidebar'
export { Queue, TrackLine } from './Queue'
export { RecentlyPlayed } from './RecentlyPlayed'
export { Visualizer } from './Visualizer'
export { announce } from './Announcer'
export { usePlaybackSidebarState, usePlaybackSidebarEscape, useOpenOnLoad } from './usePlaybackSidebarState'
export type { PlaybackSidebarMode } from './usePlaybackSidebarState'
export { usePlaybackPalette, playbackContrast } from './usePlaybackPalette'
