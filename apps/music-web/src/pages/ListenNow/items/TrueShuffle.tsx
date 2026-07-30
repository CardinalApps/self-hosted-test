import { useAppSelector } from '@cardinalapps/ui/src/hooks/useAppSelector'
import { settingsSelectors } from '@cardinalapps/ui/src/store/slices/settings'

import i18n from '../i18n.json'
import MixButton from '../../../components/MixButton'

// Starts a queue of never-ending randomized playback
function TrueShuffle() {
  const { lang } = useAppSelector(settingsSelectors.current)

  return (
    <MixButton
      dynamicQueueType="true_shuffle"
      icon="fas fa-random"
      label={i18n['action-buttons.true-shuffle'][lang]}
    />
  )
}

export default TrueShuffle
