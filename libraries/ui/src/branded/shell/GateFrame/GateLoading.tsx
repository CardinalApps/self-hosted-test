import { useEffect, useState } from 'react'
import { Spinner } from '@cardinalapps/branding/spinner'

import { useStrings } from '../../../hooks/useStrings'
import appBaseStrings from '../../../components/features/AppBase/i18n'

import { GateFrame } from './GateFrame'
import type { GateFrameProps } from './GateFrame'

export type GateLoadingProps = {
  app: GateFrameProps['app'],
  // What is under way, in words: "Reconnecting to Basement...".
  words: string,
  // After 10 s, say quietly that something is probably wrong.
  slow?: boolean,
}

const SLOW_AFTER = 10_000

// The frame with one thing happening in it, while there is nothing yet to choose.
export const GateLoading = ({ app, words, slow = false }: GateLoadingProps) => {
  const t = useStrings(appBaseStrings)
  const [late, setLate] = useState(false)

  useEffect(() => {
    if (!slow) {
      return undefined
    }
    const timer = setTimeout(() => setLate(true), SLOW_AFTER)

    return () => clearTimeout(timer)
  }, [slow])

  return (
    <GateFrame app={app}>
      <div className="flex flex-1 flex-col items-center justify-center gap-s" data-testid="gate-loading">
        <p className="m-0 inline-flex items-center gap-xs type-title text-text-soft" role="status">
          <Spinner label={null} />
          {words}
        </p>
        {late && <p className="m-0 max-w-[36ch] text-center type-body text-text-soft" data-testid="gate-loading-slow">{t('long-load-time-message')}</p>}
      </div>
    </GateFrame>
  )
}
