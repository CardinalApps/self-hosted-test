import { Navigate, useSearchParams } from 'react-router-dom'
import { StateView } from '@cardinalapps/ui/feedback/StateView'
import { gutter } from '@cardinalapps/ui/shell/Layout'
import { useStrings } from '@cardinalapps/ui/src/hooks/useStrings'

import { openTarget } from './openTarget'
import strings from './i18n'

// `routes.OPEN`: sends a link from outside the app to its page or the player, replacing itself in history.
const Open = () => {
  const t = useStrings(strings)
  const [params] = useSearchParams()
  const target = openTarget(params)

  if ('to' in target) {
    return <Navigate to={target.to} replace />
  }

  const play = params.get('play') === 'false' ? '  ·  play=false' : ''

  return (
    <div data-testid="page-open-error" className={`flex flex-col gap-s ${gutter}`}>
      <StateView kind="error" title={t('open.failed')} message={t('open.unknown-type')} />
      <p className="m-0 type-body text-text-soft whitespace-pre">
        {t('open.link', { type: params.get('mediaType') ?? '', id: params.get('contentId') ?? '' })}{play}
      </p>
    </div>
  )
}

export default Open
