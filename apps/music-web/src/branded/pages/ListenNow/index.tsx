import { Page } from '@cardinalapps/ui/shell/Page'
import { useStrings } from '@cardinalapps/ui/src/hooks/useStrings'

import strings from '../../i18n'

// Stand-in until this page's lane builds it.
const ListenNow = () => {
  const t = useStrings(strings)

  return <Page title={t('branded.page.listen-now')} data-testid="listen-now-page" />
}

export default ListenNow
