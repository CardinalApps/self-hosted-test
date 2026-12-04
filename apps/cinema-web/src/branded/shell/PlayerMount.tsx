import { PlayerHost } from '../player'

/*
  Where the player lives: once, over the whole signed-in app, outside the routes, so playback
  survives a page change.
*/
const PlayerMount = () => <PlayerHost />

export default PlayerMount
