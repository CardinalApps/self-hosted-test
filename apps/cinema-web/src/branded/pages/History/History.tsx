import { useStrings } from '@cardinalapps/ui/src/hooks/useStrings'

import Placeholder from '../../shell/Placeholder'
import strings from './i18n'

// The History tab: what was watched, newest first.
const History = () => {
  const t = useStrings(strings)

  return <Placeholder title={t('history.title')} testId="page-history" />
}

export default History
