import { useStrings } from '@cardinalapps/ui/src/hooks/useStrings'

import Placeholder from '../../shell/Placeholder'
import strings from './i18n'

// The first tab: Continue Watching, Recently Added Movies and Recently Added TV.
const WatchNow = () => {
  const t = useStrings(strings)

  return <Placeholder title={t('watch-now.title')} testId="page-watch-now" />
}

export default WatchNow
