/*
  The players/audio barrel. Lanes add exports here; reach a piece as `@cardinalapps/ui/players/audio`
  or its own folder, `@cardinalapps/ui/players/audio/<Name>` (each folder with an index.ts), through
  ui's exports map. PlayerBar and PlaybackSidebar are stand-ins the shell mounts until the player
  lanes fill them.
*/
export { PlayerBar } from './PlayerBar'
export { PlaybackSidebar } from './PlaybackSidebar'
