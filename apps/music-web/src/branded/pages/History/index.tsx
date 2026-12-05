import { Page } from '@cardinalapps/ui/shell/Page'
import { useStrings } from '@cardinalapps/ui/src/hooks/useStrings'

import strings from '../../i18n'

// Stand-in until this page's lane builds it.
const History = () => {
  const t = useStrings(strings)

  return <Page title={t('branded.page.history')} data-testid="history-page" />
}

export default History
