import { RootState } from '../../..'

/* The whole store is cached to localStorage, and a player's sources carry the tokens they were
   minted with, so a reload starts with no players. What the viewer set - volume, mute, speed and
   subtitle language - is in the preferences, which survive. The cache from before this slice
   existed also carries the old single player under `videoPlayer`, which nothing reads any more. */
export default function beforeStoreInit(state: RootState) {
  delete (state as Record<string, unknown>).videoPlayer

  if (state.video) {
    state.video.players = {}
  }
}
