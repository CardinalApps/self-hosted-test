import { Link } from 'react-router-dom'
import { buttonVariants } from '@cardinalapps/branding/button'
import { StateView } from '@cardinalapps/ui/feedback/StateView'
import { gutter } from '@cardinalapps/ui/shell/Layout'
import { useStrings } from '@cardinalapps/ui/src/hooks/useStrings'

import * as routes from '../../../routes'
import strings from '../../i18n'

// An address inside the app that names no page.
const NotFound = () => {
  const t = useStrings(strings)

  return (
    <div data-testid="page-not-found" className={`flex flex-1 flex-col ${gutter}`}>
      <StateView
        kind="empty"
        state="not-found"
        title={t('branded.not-found.title')}
        message={t('branded.not-found.message')}
        action={(
          <Link to={routes.ROOT} className={`${buttonVariants({ intent: 'primary', size: 'md' })} no-underline`} data-testid="not-found-home">
            {t('branded.not-found.home')}
          </Link>
        )}
      />
    </div>
  )
}

export default NotFound
