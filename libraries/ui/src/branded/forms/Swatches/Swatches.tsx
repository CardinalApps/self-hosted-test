import type { ReactNode } from 'react'
import { RadioGroup } from '@base-ui/react/radio-group'
import { Radio } from '@base-ui/react/radio'
import { Icon, CheckIcon } from '@cardinalapps/branding/icon'

import { ArtworkColor } from '../../media/ArtworkColor'
import { cn, ring } from '../recipes'

export type Swatch = {
  // The colour, as `#rrggbb`.
  value: string,
  // Its name, which is what a screen reader says.
  label: string,
}

export type SwatchesProps = {
  swatches: Swatch[],
  // The colour in effect. One that isn't a swatch leaves none chosen.
  value: string,
  onValueChange: (value: string) => void,
  // After the swatches, in their row: a way to pick a colour that isn't one of them.
  children?: ReactNode,
  'aria-labelledby'?: string,
  'data-testid'?: string,
}

/**
 * A choice of colour from a few named swatches: squares of the colour, the chosen one ringed in ink
 * with a check on it. Arrow keys move between them.
 */
export const Swatches = ({ swatches, value, onValueChange, children, 'aria-labelledby': labelledBy, 'data-testid': testId }: SwatchesProps) => {
  const chosen = swatches.find((swatch) => swatch.value.toLowerCase() === value.toLowerCase())?.value ?? null

  return (
    <RadioGroup
      value={chosen}
      onValueChange={(next) => onValueChange(String(next))}
      aria-labelledby={labelledBy}
      data-testid={testId}
      className="flex flex-wrap"
    >
      {swatches.map((swatch) => (
        <ArtworkColor key={swatch.value} color={swatch.value} className="contents">
          <Radio.Root
            value={swatch.value}
            aria-label={swatch.label}
            title={swatch.label}
            data-testid={testId ? `${testId}-${swatch.value.slice(1)}` : undefined}
            className={cn(
              'group flex size-[2.75rem] cursor-pointer items-center justify-center p-0',
              'border-solid border-(length:--cb-rule-row) border-transparent bg-transparent',
              'data-checked:border-text hover:border-rule',
              'transition-colors duration-fast ease-standard motion-reduce:transition-none',
              ring,
            )}
          >
            <span className="flex size-[2rem] items-center justify-center border border-solid border-rule/30 bg-(--artwork)">
              <Radio.Indicator className="flex size-[1.25rem] items-center justify-center bg-ground text-text">
                <Icon icon={CheckIcon} />
              </Radio.Indicator>
            </span>
          </Radio.Root>
        </ArtworkColor>
      ))}
      {children}
    </RadioGroup>
  )
}
