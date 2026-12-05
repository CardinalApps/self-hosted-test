import { Button } from '@cardinalapps/branding/button'
import { Icon } from '@cardinalapps/branding/icon'
import type { Glyph } from '@cardinalapps/branding/icon'
import { LevelBars } from '@cardinalapps/ui/media/music'
import { useStrings } from '@cardinalapps/ui/src/hooks/useStrings'
import type { DynamicQueueType, QueueSeedMediaType } from '@cardinalapps/ui/src/store/apis/playbackQueues'

import { useDynamicQueueAction } from '../../../hooks/useDynamicQueueAction'
import strings from './i18n'

export type MixButtonProps = {
  type: DynamicQueueType,
  seedType?: QueueSeedMediaType,
  seedId?: string,
  buttonId?: string,
  icon: Glyph,
  label: string,
  // The screen's one primary action draws in the brand red.
  primary?: boolean,
  disabled?: boolean,
  size?: 'sm' | 'md',
  'data-testid'?: string,
}

/*
  Starts a dynamic queue: a new one on the server at every press. While the queue this button
  started is playing, its glyph gives way to the moving level bars every playing thing in Music
  shows, in the red that means "playing". That is the whole party.
*/
export const MixButton = ({ type, seedType, seedId, buttonId, icon, label, primary, disabled, size = 'md', 'data-testid': testId }: MixButtonProps) => {
  const t = useStrings(strings)
  const { press, isPartyTime } = useDynamicQueueAction({ type, seedType, seedId, buttonId })

  return (
    <Button
      intent={primary ? 'primary' : 'secondary'}
      size={size}
      disabled={disabled}
      onClick={press}
      aria-label={isPartyTime ? t('listen-now.mix-playing', { mix: label }) : undefined}
      data-party={isPartyTime || undefined}
      data-testid={testId ?? 'mix-button'}
      data-queue-type={type}
    >
      {isPartyTime
        ? <LevelBars moving className={primary ? '' : 'text-primary'} />
        : <Icon icon={icon} />}
      {label}
    </Button>
  )
}
