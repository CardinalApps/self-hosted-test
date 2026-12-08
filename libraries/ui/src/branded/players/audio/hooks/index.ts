/*
  The audio player's headless hooks, reached as `@cardinalapps/ui/players/audio/hooks`. They live
  beside the legacy AudioPlayer, which calls them too, so both builds run one copy of the logic.
*/
export { usePlayerStatus } from '../../../../components/features/AudioPlayer/hooks/usePlayerStatus'
export type { PlayerStatus, PlayerStatusResult } from '../../../../components/features/AudioPlayer/hooks/usePlayerStatus'
export { usePlaybackProgress } from '../../../../components/features/AudioPlayer/hooks/usePlaybackProgress'
export type { PlaybackProgress } from '../../../../components/features/AudioPlayer/hooks/usePlaybackProgress'
export { usePlayerTransport } from '../../../../components/features/AudioPlayer/hooks/usePlayerTransport'
export type { PlayerTransport } from '../../../../components/features/AudioPlayer/hooks/usePlayerTransport'
export { usePlayerAudioParams } from '../../../../components/features/AudioPlayer/hooks/usePlayerAudioParams'
export { useVolumeControl, volumeLevel } from '../../../../components/features/AudioPlayer/hooks/useVolumeControl'
export type { VolumeControl, VolumeLevel } from '../../../../components/features/AudioPlayer/hooks/useVolumeControl'
export { usePlaybackRate, RATE_STEPS, formatRate } from '../../../../components/features/AudioPlayer/hooks/usePlaybackRate'
export { useRepeatOptions } from '../../../../components/features/AudioPlayer/hooks/useRepeatOptions'
export type { RepeatOptions } from '../../../../components/features/AudioPlayer/hooks/useRepeatOptions'
export { usePlayerPaging } from '../../../../components/features/AudioPlayer/hooks/usePlayerPaging'
export type { PlayerPaging } from '../../../../components/features/AudioPlayer/hooks/usePlayerPaging'
export { useSharedVisiblePlayer } from '../../../../components/features/AudioPlayer/hooks/useSharedVisiblePlayer'
