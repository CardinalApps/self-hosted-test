import { useStrings } from '../../../../hooks/useStrings'
import { beadSizes } from '../../../../components/layout/Beads/beadSizes'

import strings from '../i18n'

export type Bead = {
  id?: string | number,
  // The track's plays. None reads as an outline.
  value?: number,
  // Names the bead in its tooltip: the track's title.
  label?: string,
}

export type BeadsProps = {
  beads: Bead[],
  // Names the row for assistive technology. "Plays per track" by default.
  label?: string,
  className?: string,
  'data-testid'?: string,
}

// Six sizes, smallest to largest, so a row reads as a shape without a style per bead.
const STEPS = ['size-[0.5rem]', 'size-[0.625rem]', 'size-[0.75rem]', 'size-[0.875rem]', 'size-[1rem]', 'size-[1.125rem]']
const RATIO = 2.25

/*
  One dot per track, sized by its plays against the rest of the row's, so a release's favourites
  stand out at a glance. A track never played is an outline.
*/
export const Beads = ({ beads, label, className, 'data-testid': testId = 'beads' }: BeadsProps) => {
  const t = useStrings(strings)
  const sizes = beadSizes(beads, 1, RATIO)

  return (
    <span role="img" aria-label={label ?? t('music-kit.beads.label')} data-slot="beads" data-testid={testId} className={`flex flex-wrap items-center gap-2xs ${className ?? ''}`}>
      {beads.map((bead, index) => {
        const step = STEPS[Math.round(((sizes[index] - 1) / (RATIO - 1)) * (STEPS.length - 1))] ?? STEPS[0]
        const played = (bead.value ?? 0) > 0
        return (
          <span key={bead.id ?? index} className="grid size-[1.125rem] place-items-center" title={bead.label ? t('music-kit.beads.track', { label: bead.label, plays: bead.value ?? 0 }) : undefined}>
            <span
              data-played={played || undefined}
              className={`block rounded-circle ${step} ${played ? 'bg-text-soft' : 'border-solid border-(length:--cb-rule-row) border-text-soft/60'}`}
            />
          </span>
        )
      })}
    </span>
  )
}

// A row's place while its tracks load: one faint dot per track it will hold.
export const BeadsSkeleton = ({ count, className }: { count: number, className?: string }) => (
  <span aria-hidden="true" data-slot="beads-skeleton" className={`flex flex-wrap items-center gap-2xs ${className ?? ''}`}>
    {Array.from({ length: count }, (_, index) => (
      <span key={index} className="grid size-[1.125rem] place-items-center">
        <span className="block size-[0.5rem] rounded-circle bg-rule" />
      </span>
    ))}
  </span>
)
