import { useStrings } from '@cardinalapps/ui/src/hooks/useStrings'
import { useGetArtworkCreditsQuery } from '@cardinalapps/ui/src/store/apis/cinemaArtwork'
import type { CinemaArtwork } from '@cardinalapps/ui/src/store/types/cinema'

import i18n from './i18n.json'
import './ArtworkPicker.css'

/**
 * Credits the providers whose artwork this title shows, which the providers require wherever their
 * artwork appears. Nothing renders for artwork from the library's own files.
 */
function ArtworkCredit({ artwork }: { artwork: CinemaArtwork[] | undefined }) {
  const t = useStrings(i18n)
  const providers = new Set(artwork?.map((row) => row.provider).filter(Boolean))
  const { data: credits } = useGetArtworkCreditsQuery(undefined, { skip: !providers.size })
  const shown = credits?.filter((credit) => providers.has(credit.id)) ?? []

  if (!shown.length) {
    return null
  }

  return (
    <p className="artwork-credit" data-testid="artwork-credit">
      {shown.map((credit, index) => (
        <span key={credit.id} title={credit.attribution}>
          {index > 0 ? ', ' : `${t('credit').replace('{names}', '')}`}
          <a href={credit.url} target="_blank" rel="noreferrer">{credit.name}</a>
        </span>
      ))}
    </p>
  )
}

export default ArtworkCredit
