# Player hooks (lane b) — signatures for lane (c)

Import from `@cardinalapps/ui/players/audio/hooks` (inside `libraries/ui/src/branded/players/audio/**`,
use the relative `../hooks`). Implementations live in
`libraries/ui/src/components/features/AudioPlayer/hooks/` so the legacy AudioPlayer calls the same code.
Every hook accepts `playerId` as optional and is inert without it, so call them unconditionally.

```ts
// Which player the views show. Same rule as legacy useVisiblePlayer (newest added; newest playing wins),
// but ONE value for the whole app: bar, sidebar and pages agree, and a switch made in one shows in all.
// It starts over when the signed-in local user changes (sign-out, switch user).
useSharedVisiblePlayer(): [playerId: string | undefined, setVisible: (playerId: string) => void]

// The player, its track (useGetMusicTrackQuery) and the transport state to show.
usePlayerStatus(playerId?: string): { player?: Player, track?: MusicTrackType, status: 'idle' | 'loading' | 'playing' | 'paused' }

// Playhead / buffered end / duration, polled from the Howl every 250 ms (Howl re-read each tick).
// Pass the track id so it resets on track change, and the track's duration as the fallback.
usePlaybackProgress(playerId?: string, trackId?: string, fallbackDuration?: number): { seconds: number, buffered: number, duration: number }

// Transport. play() = play({ trackIds: [trackId] }) as legacy; previous() does the >8 s restart dance.
usePlayerTransport(playerId?: string): { play(), pause(), previous(): Promise<void>, next(), stop(), seek(seconds) }

// Re-applies the stored rate and volume to each new Howl. The bar mounts this for EVERY player, always,
// so the sidebar does not need to (calling it too is harmless: it is idempotent).
usePlayerAudioParams(playerId?: string): void

// Volume: change() is live on the Howl during a drag, commit() writes the store on release.
useVolumeControl(playerId?: string): { volume: number, level: 'off' | 'low' | 'high', change(v), commit(v), toggleMute() }
volumeLevel(volume: number): 'off' | 'low' | 'high'

// Speed.
RATE_STEPS = [0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4]; formatRate(rate) => '1.5×'
usePlaybackRate(playerId?: string): { rate: number, steps: typeof RATE_STEPS, set(rate) }

// Repeat: options are off, queue (only when the queue has > 1 item), track.
useRepeatOptions(playerId?: string): { repeat: RepeatMode, options: RepeatMode[], set(mode), cycle() }

// Page the shown player through all players, wrapping. canPage = more than one player and onSwitch given.
usePlayerPaging(playerId?: string, onSwitch?: (id: string) => void): { canPage, index, count, previous(), next() }
```

Components lane (b) exports from `@cardinalapps/ui/players/audio` that the sidebar may reuse if it shows
transport: `Transport`, `Scrubber`, `VolumeControl`, `SpeedControl`, `RepeatControl`, `NowPlaying`
(props are in each file). The bar is always mounted while a player exists, including while the
sidebar is open.
