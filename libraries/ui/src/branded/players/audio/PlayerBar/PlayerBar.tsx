import { gutter } from '../../../shell/Layout'

/*
  Stand-in for the audio player bar, filled by the player lane: paper with a rule above, glass when
  the setting is on. The shell places it along the bottom of the window and leaves room for it.
*/
export const PlayerBar = () => (
  <div
    data-testid="player-bar"
    className={`flex h-[4.5rem] items-center gap-s border-x-0 border-t-(length:--cb-rule-row) border-b-0 border-solid border-rule glass-ground ${gutter}`}
  >
    <span aria-hidden="true" className="aspect-square h-[3rem] bg-surface-hover" />
  </div>
)
