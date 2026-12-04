import { buttonShape } from '@cardinalapps/branding/button'

import { useStrings } from '../../../hooks/useStrings'
import { cn } from '../../forms/recipes'
import { glass } from '../glass'
import strings from '../UpNext/i18n'

/* Where Up Next was, after Pause after this, until the episode ends: the next one then loads and
   waits, paused, at its start. */
export const PauseAfterChip = ({ className }: { className?: string }) => {
  const t = useStrings(strings)

  return (
    <p
      role="status"
      data-testid="pause-after-chip"
      className={cn('pointer-events-auto m-0 px-m py-xs type-body font-semibold text-text', glass, buttonShape, className)}
    >
      {t('up-next.pausing-after')}
    </p>
  )
}
