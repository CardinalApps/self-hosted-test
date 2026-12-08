import type { ReactNode } from 'react'
import { Button } from '@cardinalapps/branding/button'
import { StateView } from '@cardinalapps/ui/feedback/StateView'
import type { LoadError } from '@cardinalapps/ui/feedback/StateView'
import { useStrings } from '@cardinalapps/ui/src/hooks/useStrings'

import strings from './i18n'

type ErrorStateProps = {
  error: LoadError,
  level?: 1 | 2,
  onRetry: () => void,
  // What a failure that cannot pass offers instead of Retry: usually a BackLink.
  way?: ReactNode,
}

/*
  A load that failed: what failed and why, then Retry (secondary: it is not the screen's action)
  only for a failure that can pass. Nothing with this id, or an account that may not see it, will
  not pass, so those offer `way` instead.
*/
export const ErrorState = ({ error, level = 1, onRetry, way }: ErrorStateProps) => {
  const t = useStrings(strings)
  const canPass = error.retry && error.state !== 'not-found' && error.state !== 'forbidden'

  return (
    <div className="flex flex-col items-start gap-s" data-testid="page-error">
      <StateView kind="error" level={level} {...error} />
      {canPass
        ? <Button intent="secondary" size="md" onClick={onRetry} data-testid="state-view-retry">{t('page-error.retry')}</Button>
        : way}
    </div>
  )
}
