import VideoEngine from './VideoEngine'

/* One engine per player, keyed by the player's id, like useHowler's Howls. Outside of React on
   purpose: a player keeps playing through every mount and unmount of the views that show it. */
const engines: Record<string, VideoEngine> = {}

export const getEngine = (playerId: string): VideoEngine | undefined => engines[playerId]

/* A view can mount in the same commit that opened its player, before the driver's effect has run,
   so whichever of the two asks first creates the engine. */
export const ensureEngine = (playerId: string): VideoEngine => {
  if (!engines[playerId]) {
    engines[playerId] = new VideoEngine()
  }

  return engines[playerId]
}

export const destroyEngine = (playerId: string) => {
  engines[playerId]?.destroy()
  delete engines[playerId]
}

export const engineIds = (): string[] => Object.keys(engines)
