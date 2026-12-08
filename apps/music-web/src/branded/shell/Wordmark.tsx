import { Link } from 'react-router-dom'
import { focusRing } from '@cardinalapps/ui/shell/Layout'
import { useStrings } from '@cardinalapps/ui/src/hooks/useStrings'
import { MusicRoutes } from '@cardinalapps/ui/src/lib/net/router'

import strings from '../i18n'

const look = 'flex items-baseline gap-[0.3em] whitespace-nowrap font-wordmark text-(length:--cb-type-wordmark-font-size) leading-none text-text no-underline'

/*
  "Cardinal Music" in the wordmark face, home to Listen Now; "Music" alone where the header is
  crowded. Off the app (`link={false}`, on the sign-in screens) it is the mark alone, going nowhere.
*/
const Wordmark = ({ link = true }: { link?: boolean }) => {
  const t = useStrings(strings)
  const mark = (
    <>
      <span aria-hidden="true" className="@max-[11.5rem]:hidden">{t('branded.wordmark.brand')}</span>
      <span aria-hidden="true" className="text-text-soft">{t('branded.wordmark.app')}</span>
    </>
  )

  if (!link) {
    return (
      <p className={`m-0 ${look}`} data-testid="app-wordmark">
        <span className="sr-only">{t('branded.app-name')}</span>
        {mark}
      </p>
    )
  }

  return (
    <Link to={MusicRoutes.root} aria-label={t('branded.app-name')} data-testid="app-wordmark" className={`${look} ${focusRing}`}>
      {mark}
    </Link>
  )
}

export default Wordmark
