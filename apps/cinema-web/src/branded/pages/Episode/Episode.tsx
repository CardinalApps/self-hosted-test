import { useStrings } from '@cardinalapps/ui/src/hooks/useStrings'

import Placeholder from '../../shell/Placeholder'
import strings from './i18n'

// An episode, opened from its show: `routes.EPISODE`, `:id`.
const Episode = () => {
  const t = useStrings(strings)

  return <Placeholder title={t('episode.title')} testId="page-episode" />
}

export default Episode
