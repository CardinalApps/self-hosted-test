import { Page } from '@cardinalapps/ui/shell/Page'
import { useStrings } from '@cardinalapps/ui/src/hooks/useStrings'

import strings from '../../i18n'

// Stand-in until this page's lane builds it.
const Artists = () => {
  const t = useStrings(strings)

  return <Page title={t('branded.page.artists')} data-testid="artists-page" />
}

export default Artists
