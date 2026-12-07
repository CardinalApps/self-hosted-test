import { useStrings } from '@cardinalapps/ui/src/hooks/useStrings'

import { Library } from '../Library'
import strings from './i18n'

const TV = () => {
  const t = useStrings(strings)

  return <Library kind="tv" title={t('tv.title')} />
}

export default TV
