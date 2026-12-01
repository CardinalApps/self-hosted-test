import { Spinner } from '@cardinalapps/branding/spinner'

import { GateFrame } from './GateFrame'
import type { GateFrameProps } from './GateFrame'

export type GateLoadingProps = {
  app: GateFrameProps['app'],
  // What is under way, in words: "Reconnecting to Basement...".
  words: string,
}

// The frame with one thing happening in it, while there is nothing yet to choose.
export const GateLoading = ({ app, words }: GateLoadingProps) => (
  <GateFrame app={app}>
    <div className="flex flex-1 items-center justify-center" data-testid="gate-loading">
      <p className="m-0 inline-flex items-center gap-xs type-title text-text-soft" role="status">
        <Spinner label={null} />
        {words}
      </p>
    </div>
  </GateFrame>
)
