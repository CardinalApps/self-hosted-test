import { Link } from 'react-router-dom'
import { focusRing } from '@cardinalapps/ui/shell/Layout'
import { useStrings } from '@cardinalapps/ui/src/hooks/useStrings'
import { MusicRoutes } from '@cardinalapps/ui/src/lib/net/router'

import strings from '../i18n'

// "Cardinal Music" in the wordmark face, home to Listen Now; "Music" alone where the header is crowded.
const Wordmark = () => {
  const t = useStrings(strings)

  return (
    <Link
      to={MusicRoutes.root}
      aria-label={t('branded.app-name')}
      data-testid="app-wordmark"
      className={`flex items-baseline gap-[0.3em] whitespace-nowrap font-wordmark text-(length:--cb-type-wordmark-font-size) leading-none text-text no-underline ${focusRing}`}
    >
      <span aria-hidden="true" className="@max-[11.5rem]:hidden">{t('branded.wordmark.brand')}</span>
      <span aria-hidden="true" className="text-text-soft">{t('branded.wordmark.app')}</span>
    </Link>
  )
}

export default Wordmark
