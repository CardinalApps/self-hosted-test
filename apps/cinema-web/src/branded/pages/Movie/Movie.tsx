import { useStrings } from '@cardinalapps/ui/src/hooks/useStrings'

import Placeholder from '../../shell/Placeholder'
import strings from './i18n'

// A movie, opened from Movies or Watch Now: `routes.MOVIE`, `:id`.
const Movie = () => {
  const t = useStrings(strings)

  return <Placeholder title={t('movie.title')} testId="page-movie" />
}

export default Movie
