import { Spinner } from '@cardinalapps/branding/spinner'

import { useStrings } from '../../../hooks/useStrings'

import strings from './i18n'

// Centred over the picture while a file is opened or the player waits for more of it.
export const PlayerSpinner = () => {
  const t = useStrings(strings)

  return (
    <div data-testid="player-spinner" className="pointer-events-none absolute inset-0 grid place-items-center type-display-m text-text">
      <Spinner label={t('player.loading')} />
    </div>
  )
}
