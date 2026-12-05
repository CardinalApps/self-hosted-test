import { StateView } from '@cardinalapps/ui/feedback/StateView'
import { gutter } from '@cardinalapps/ui/shell/Layout'
import { useStrings } from '@cardinalapps/ui/src/hooks/useStrings'

import strings from '../../i18n'

// Any address inside the app that isn't a page.
const NotFound = () => {
  const t = useStrings(strings)

  return (
    <div data-testid="not-found-page" className={gutter}>
      <StateView kind="error" state="not-found" title={t('branded.not-found.title')} message={t('branded.not-found.message')} />
    </div>
  )
}

export default NotFound
