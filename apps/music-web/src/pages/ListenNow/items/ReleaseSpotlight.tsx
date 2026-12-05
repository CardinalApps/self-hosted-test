import Card from '@cardinalapps/ui/src/components/layout/Card'
import Shimmer from '@cardinalapps/ui/src/components/layout/Shimmer'
import Spotlight from '@cardinalapps/ui/src/components/interaction/Spotlight'
import Tags from '@cardinalapps/ui/src/components/interaction/Tags'
import H3 from '@cardinalapps/ui/src/components/typography/H3'
import { useAppSelector } from '@cardinalapps/ui/src/hooks/useAppSelector'
import useAppUrl from '@cardinalapps/ui/src/hooks/useAppUrl'
import { settingsSelectors } from '@cardinalapps/ui/src/store/slices/settings'
import { MusicReleaseSpotlightType } from '@cardinalapps/ui/src/store/apis/recommendations'

import DynamicQueueActionButton from '../../../components/DynamicQueueActionButton'
import { formatShortDate } from '../../../utils/date'
import { RELEASE_REASONS, reasonKind, useReleaseSpotlight } from './useSpotlights'

import i18n from '../i18n.json'

// Renders the reason the server picked the release as one friendly sentence
const reasonSentence = (spotlight: MusicReleaseSpotlightType, lang: string): string => {
  const { trackTitle } = spotlight.reason
  const sentence = i18n[`release-spotlight.reason.${reasonKind(spotlight.reason, RELEASE_REASONS)}`][lang]

  return trackTitle ? sentence.replace('{track}', trackTitle) : sentence
}

type ReleaseSpotlightProps = {
  /** This block's position among the page's release spotlights; each gets a different release and reason. */
  position?: number,
}

// The spotlighted release of the day, with the reason it was picked
function ReleaseSpotlight({ position = 0 }: ReleaseSpotlightProps) {
  const appUrl = useAppUrl()
  const { lang } = useAppSelector(settingsSelectors.current)

  const { isLoading, spotlight, cover, stats: counts } = useReleaseSpotlight(position)

  if (isLoading) {
    return <Shimmer />
  }

  /* Later positions run dry long before the library is empty, so they say the day ran out of
     picks rather than blaming the library the way the first spotlight does. */
  if (!spotlight) {
    const emptyKey = position ? 'release-spotlight.empty-sequence' : 'release-spotlight.empty'

    return (
      <Card header={<H3>{i18n['release-spotlight.title'][lang]}</H3>}>
        <p>{i18n[emptyKey][lang]}</p>
      </Card>
    )
  }

  const stats = counts.map(({ kind, num }) => (
    i18n[`release-spotlight.num-${kind}.${num === 1 ? 'singular' : 'plural'}`][lang].replace('{num}', String(num))
  ))

  return (
    <Spotlight
      kicker={`${i18n['release-spotlight.title'][lang]} #${position + 1}`}
      date={formatShortDate(new Date(), lang)}
      title={spotlight.title}
      titleLink={appUrl('release', {
        params: {
          ':id': spotlight.musicReleaseId,
        },
      })}
      reason={reasonSentence(spotlight, lang)}
      image={cover?.src}
      imageColor={cover?.color}
      stats={!!stats.length && <Tags tags={stats} size="small" />}
      actions={
        <>
          <DynamicQueueActionButton
            dynamicQueueType={spotlight.queueType}
            buttonId="release-spotlight"
            seedMediaType="music_release"
            seedMediaId={spotlight.musicReleaseId}
            icon="fas fa-star"
            label={i18n['action-buttons.spotlight'][lang]}
          />
          <DynamicQueueActionButton
            dynamicQueueType="house_mix"
            seedMediaType="music_release"
            seedMediaId={spotlight.musicReleaseId}
            icon="fas fa-dna"
            label={i18n['action-buttons.house-mix'][lang]}
          />
        </>
      }
    />
  )
}

export default ReleaseSpotlight
