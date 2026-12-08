import { useStrings } from '../../../hooks/useStrings'
import { Progress } from '../../forms/Progress'

import strings from './i18n'

export type WatchProgressProps = {
  // How far through, from 0 to 1.
  value: number,
  className?: string,
}

// A resume bar over art: the brand's Progress on the scrim, labelled for what it measures.
export const WatchProgress = ({ value, className }: WatchProgressProps) => {
  const t = useStrings(strings)
  const percent = Math.round(Math.min(1, Math.max(0, value)) * 100)

  return (
    <Progress
      label={t('watch-progress.label')}
      value={percent}
      shape="bar"
      surface="media"
      valueText={() => t('watch-progress.value', { percent })}
      className={className}
    />
  )
}
