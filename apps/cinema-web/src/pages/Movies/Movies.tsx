import { useStrings } from '@cardinalapps/ui/src/hooks/useStrings'

import { Library } from '../Library'
import strings from './i18n'

const Movies = () => {
  const t = useStrings(strings)

  return <Library kind="movies" title={t('movies.title')} />
}

export default Movies
