import { Fragment } from 'react'
import { useStrings } from '@cardinalapps/ui/src/hooks/useStrings'
import { useGetArtworkCreditsQuery } from '@cardinalapps/ui/src/store/apis/cinemaArtwork'
import type { CinemaArtwork } from '@cardinalapps/ui/src/store/types/cinema'

import strings from './i18n'

// The providers of the artwork a page draws, in the order the credits list them.
export const providersOf = (artwork: CinemaArtwork[] | undefined, kinds: CinemaArtwork['kind'][]) => new Set(
  (artwork ?? []).filter((row) => row.source === 'provider' && row.provider && kinds.includes(row.kind)).map((row) => row.provider as string),
)

type ArtworkCreditProps = {
  artwork: CinemaArtwork[] | undefined,
  // The kinds the page draws; provider art of any other kind isn't on screen to credit.
  kinds: CinemaArtwork['kind'][],
}

/*
  Credits the providers whose artwork the page shows, which the providers require wherever their
  artwork appears. Nothing renders for artwork from the library's own files.
*/
export const ArtworkCredit = ({ artwork, kinds }: ArtworkCreditProps) => {
  const t = useStrings(strings)
  const providers = providersOf(artwork, kinds)
  const { data: credits } = useGetArtworkCreditsQuery(undefined, { skip: !providers.size })
  const shown = credits?.filter((credit) => providers.has(credit.id)) ?? []

  if (!shown.length) {
    return null
  }

  return (
    <p data-testid="artwork-credit" data-providers={shown.map((credit) => credit.id).join(',')} className="m-0 type-body-s text-text-soft">
      {t('artwork.credit')}
      {' '}
      {shown.map((credit, index) => (
        <Fragment key={credit.id}>
          {index > 0 && ', '}
          <a href={credit.url} target="_blank" rel="noreferrer" title={credit.attribution} className="text-text-soft underline decoration-rule underline-offset-2 hover:text-text hover:decoration-current">
            {credit.name}
          </a>
        </Fragment>
      ))}
    </p>
  )
}
