import { Toggle } from '@base-ui/react/toggle'
import { ToggleGroup } from '@base-ui/react/toggle-group'
import { Icon, type Glyph } from '@cardinalapps/branding/icon'

import { cn, ring, squareOrRound } from '../recipes'

export type SegmentedOption<T extends string> = {
  value: T,
  /** The segment's name, in sentence case. With `iconOnly`, it is only spoken. */
  label: string,
  icon?: Glyph,
  iconOnly?: boolean,
  disabled?: boolean,
}

export type SegmentedControlProps<T extends string> = {
  /** What the segments choose between, in sentence case: "View", "Sort by". It names the group. */
  label: string,
  options: SegmentedOption<T>[],
  value?: T,
  defaultValue?: T,
  onValueChange?: (value: T) => void,
  disabled?: boolean,
  className?: string,
  'data-testid'?: string,
}

/**
 * One of a few ways to see the same thing, side by side in one bar: grid or list, a sort order, a
 * filter. Exactly one is always chosen, filled in ink in Haus and in the accent in Theater, as
 * branding's tabs are; the arrow keys move between segments. Places to go are Tabs, not segments.
 */
export const SegmentedControl = <T extends string>({
  label,
  options,
  value,
  defaultValue,
  onValueChange,
  disabled,
  className,
  'data-testid': testId,
}: SegmentedControlProps<T>) => (
  <ToggleGroup<T>
    data-slot="segmented-control"
    data-testid={testId}
    aria-label={label}
    disabled={disabled}
    value={value === undefined ? undefined : [value]}
    defaultValue={defaultValue === undefined ? undefined : [defaultValue]}
    // A press on the chosen segment would clear the group; a segmented control always has one.
    onValueChange={(values) => {
      const [next] = values
      if (next !== undefined) onValueChange?.(next)
    }}
    className={cn(
      'inline-flex w-fit items-center gap-2xs p-2xs',
      'border-solid border-(length:--cb-rule-row) border-rule bg-glass',
      squareOrRound,
      className,
    )}
  >
    {options.map((option) => (
      <Toggle
        key={option.value}
        value={option.value}
        disabled={option.disabled}
        aria-label={option.iconOnly ? option.label : undefined}
        data-slot="segmented-control-item"
        className={cn(
          'inline-flex cursor-pointer items-center justify-center gap-2xs px-s py-xs whitespace-nowrap select-none type-body-s',
          'border-0 bg-transparent text-text',
          option.iconOnly && 'px-xs',
          squareOrRound,
          '[transition-property:var(--cb-motion-properties)] duration-fast ease-standard',
          'not-data-pressed:hover:bg-(--cb-interaction-hover-background) data-pressed:bg-primary data-pressed:text-primary-foreground',
          'haus:data-pressed:bg-text haus:data-pressed:text-ground',
          ring,
          'data-disabled:cursor-not-allowed data-disabled:text-disabled data-disabled:hover:bg-transparent',
        )}
      >
        {option.icon && <Icon icon={option.icon} />}
        {!option.iconOnly && option.label}
      </Toggle>
    ))}
  </ToggleGroup>
)
