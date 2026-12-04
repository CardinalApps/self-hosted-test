import { useStrings } from '@cardinalapps/ui/src/hooks/useStrings'

import Placeholder from '../../shell/Placeholder'
import strings from './i18n'

// The Movies tab: the library grid, with sort, genre and search.
const Movies = () => {
  const t = useStrings(strings)

  return <Placeholder title={t('movies.title')} testId="page-movies" />
}

export default Movies
