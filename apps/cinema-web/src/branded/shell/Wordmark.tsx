import { Link } from 'react-router-dom'
import { focusRing } from '@cardinalapps/ui/shell/Layout'
import { useStrings } from '@cardinalapps/ui/src/hooks/useStrings'

import * as routes from '../../routes'
import strings from '../i18n'

// The "Cardinal / Cinema" logotype in the wordmark face, home to Watch Now.
const Wordmark = () => {
  const t = useStrings(strings)

  return (
    <Link
      to={routes.ROOT}
      aria-label={t('branded.app-name')}
      data-testid="app-wordmark"
      className={`flex flex-col rounded-thumbnail font-wordmark leading-[0.9] tracking-[-0.01em] text-text no-underline ${focusRing}`}
    >
      <span aria-hidden="true" className="text-(length:--cb-type-title-font-size) md:text-(length:--cb-type-heading-font-size)">{t('branded.wordmark.brand')}</span>
      <span aria-hidden="true" className="text-(length:--cb-type-body-font-size) md:text-(length:--cb-type-wordmark-font-size)">{t('branded.wordmark.app')}</span>
    </Link>
  )
}

export default Wordmark
