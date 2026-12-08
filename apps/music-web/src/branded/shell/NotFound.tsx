import { Link } from 'react-router-dom'
import { Button } from '@cardinalapps/branding/button'
import { EmptyState } from '@cardinalapps/ui/feedback/EmptyState'
import { gutter } from '@cardinalapps/ui/shell/Layout'
import { pageArrival } from '@cardinalapps/ui/shell/Page'
import { useStrings } from '@cardinalapps/ui/src/hooks/useStrings'
import { MusicRoutes } from '@cardinalapps/ui/src/lib/net/router'

import strings from '../i18n'

// Any address inside the app that isn't a page: one line, and the way home.
const NotFound = () => {
  const t = useStrings(strings)

  return (
    <div data-testid="not-found-page" data-slot="state-view" data-state="not-found" className={`flex flex-1 flex-col items-center justify-center py-xl ${gutter} ${pageArrival}`}>
      <EmptyState
        level={1}
        title={t('branded.not-found.title')}
        action={<Button intent="secondary" nativeButton={false} render={<Link to={MusicRoutes.root} />} data-testid="not-found-home">{t('branded.not-found.home')}</Button>}
      >
        {t('branded.not-found.message')}
      </EmptyState>
    </div>
  )
}

export default NotFound
