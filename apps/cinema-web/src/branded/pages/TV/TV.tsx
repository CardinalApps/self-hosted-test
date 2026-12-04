import { useStrings } from '@cardinalapps/ui/src/hooks/useStrings'

import Placeholder from '../../shell/Placeholder'
import strings from './i18n'

// The TV tab: the shows grid.
const TV = () => {
  const t = useStrings(strings)

  return <Placeholder title={t('tv.title')} testId="page-tv" />
}

export default TV
