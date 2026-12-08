import Button from '@cardinalapps/ui/src/components/interaction/Button'
import { useAppSelector } from '@cardinalapps/ui/src/hooks/useAppSelector'
import { useVisiblePlayer } from '@cardinalapps/ui/src/hooks/useVisiblePlayer'
import { settingsSelectors } from '@cardinalapps/ui/src/store/slices/settings'
import { MusicTrackType } from '@cardinalapps/ui/src/store/apis/musicTracks'

import DynamicQueueActionButton from '../../components/DynamicQueueActionButton'
import { useQueueVerbs } from '../../hooks/useQueueVerbs'
import { releasePlayModes, type ReleasePlayModeKey } from './releasePlayModes'
import { useReleaseResume } from './useReleaseResume'

import i18n from './i18n.json'

type ReleasePlayActionsProps = {
  releaseId: string,
  orderedTracks: MusicTrackType[],
}

/**
 * The stack of "play this album" buttons: the House Mix and Encore action buttons on
 * top, and a grid of one-press playback modes under them. Every mode can also feed the
 * current queue instead of starting fresh, via its choices.
 */
function ReleasePlayActions({
  releaseId,
  orderedTracks,
}: ReleasePlayActionsProps) {
  const { lang } = useAppSelector(settingsSelectors.current)
  const [visiblePlayer] = useVisiblePlayer()
  const verbs = useQueueVerbs(visiblePlayer)

  const resumeIds = useReleaseResume(releaseId, orderedTracks)

  const presentation: Record<ReleasePlayModeKey, { label: string, icon: string }> = {
    'play': { label: i18n['music-release.play-actions.play'][lang], icon: 'fas fa-play' },
    'shuffle': { label: i18n['music-release.play-actions.shuffle'][lang], icon: 'fas fa-random' },
    'favorites': { label: i18n['music-release.play-actions.favorites'][lang], icon: 'fas fa-star' },
    'unheard': { label: i18n['music-release.play-actions.unheard'][lang], icon: 'fas fa-seedling' },
    'top-tracks': { label: i18n['music-release.play-actions.top-tracks'][lang], icon: 'fas fa-trophy' },
    'resume': { label: i18n['music-release.play-actions.resume'][lang], icon: 'fas fa-history' },
  }

  const modes = releasePlayModes(orderedTracks, resumeIds).map((mode) => ({ ...mode, ...presentation[mode.key] }))

  const handlePlay = (getIds: () => string[]) => verbs.play(getIds())

  const handleQueueChoice = (getIds: () => string[], insert: 'next' | 'end') => (
    insert === 'next' ? verbs.playNext(getIds()) : verbs.addToQueue(getIds())
  )

  return (
    <div className="release-play-actions">
      <div className="release-mix-row">
        <DynamicQueueActionButton
          seedMediaType="music_release"
          seedMediaId={releaseId}
          dynamicQueueType="house_mix"
          icon="fas fa-dna"
          label={i18n['music-release.play-actions.house-mix'][lang]}
        />
        <DynamicQueueActionButton
          seedMediaType="music_release"
          seedMediaId={releaseId}
          dynamicQueueType="encore"
          icon="fas fa-theater-masks"
          label={i18n['music-release.play-actions.encore'][lang]}
        />
      </div>
      <div className="release-play-modes">
        {modes.map((mode) => (
          <Button
            key={mode.key}
            icon={mode.icon}
            disabled={!mode.ids.length}
            onClick={() => handlePlay(mode.getIds)}
            choices={[
              {
                label: i18n['music-release.play-actions.play-next'][lang],
                icon: 'fas fa-step-forward',
                onSelect: () => handleQueueChoice(mode.getIds, 'next'),
              },
              {
                label: i18n['music-release.play-actions.add-to-queue'][lang],
                icon: 'fas fa-plus',
                onSelect: () => handleQueueChoice(mode.getIds, 'end'),
              },
            ]}
          >
            {mode.label}
          </Button>
        ))}
      </div>
    </div>
  )
}

export default ReleasePlayActions
