import { useStrings } from '@cardinalapps/ui/src/hooks/useStrings'

import Placeholder from '../../shell/Placeholder'
import strings from './i18n'

// A show, opened from TV or Watch Now: `routes.SHOW`, `:id`.
const Show = () => {
  const t = useStrings(strings)

  return <Placeholder title={t('show.title')} testId="page-show" />
}

export default Show
