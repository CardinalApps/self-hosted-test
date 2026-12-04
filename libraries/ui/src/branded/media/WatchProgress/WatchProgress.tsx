import { useStrings } from '../../../hooks/useStrings'

import strings from './i18n'

export type WatchProgressProps = {
  // How far through, from 0 to 1.
  value: number,
  className?: string,
}

const widths = ['w-0', 'w-[5%]', 'w-[10%]', 'w-[15%]', 'w-[20%]', 'w-[25%]', 'w-[30%]', 'w-[35%]', 'w-[40%]', 'w-[45%]', 'w-[50%]', 'w-[55%]', 'w-[60%]', 'w-[65%]', 'w-[70%]', 'w-[75%]', 'w-[80%]', 'w-[85%]', 'w-[90%]', 'w-[95%]', 'w-full']

/*
  How much of a title has been watched: the brand gradient on a pale track. The fill is drawn in 5%
  steps, which is finer than the bar is wide on any card, and never shorter than its own height.
*/
export const WatchProgress = ({ value, className }: WatchProgressProps) => {
  const t = useStrings(strings)
  const clamped = Math.min(1, Math.max(0, value))
  const percent = Math.round(clamped * 100)

  return (
    <span
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      aria-label={t('watch-progress.label', { percent })}
      data-slot="watch-progress"
      className={`block h-2xs overflow-hidden rounded-progress bg-text/22 ${className ?? ''}`}
    >
      <span className={`block h-full min-w-2xs rounded-progress bg-linear-to-r from-accent to-accent-amber ${widths[Math.round(clamped * 20)]}`} />
    </span>
  )
}
