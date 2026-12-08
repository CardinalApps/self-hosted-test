import { useRef } from 'react'
import type { KeyboardEvent, Ref } from 'react'
import { Icon, CaretRightIcon, CheckIcon } from '@cardinalapps/branding/icon'

export type Choice = {
  id: string,
  label: string,
  // A second line under the label.
  detail?: string,
  // A short status at the row's end: "Current", "Not responding".
  aside?: string,
  asideTone?: 'good' | 'warning',
  disabled?: boolean,
  // A caret at the row's end: choosing it opens more.
  chevron?: boolean,
}

export type ChoiceListProps = {
  choices: Choice[],
  // The choice that is in effect, checked; the list opens on it.
  selectedId?: string,
  onPick: (id: string) => void,
  // Names the list: the sheet's title.
  'aria-labelledby'?: string,
  // Takes the row that should have focus first: the selected one, else the first enabled.
  initialRef?: Ref<HTMLButtonElement>,
  // The test id of each row, which also carries `data-option`.
  optionTestId?: string,
  // Rows sized for a popout under a pointer, rather than for a sheet read from across the room.
  compact?: boolean,
  'data-testid'?: string,
}

const asideTones = {
  good: 'text-status-good',
  warning: 'text-label',
}

/*
  Rows to choose one from, as the TV's options sheet and pickers draw them: the label, an optional
  detail and aside, a check on the one in effect. Focus fills a row with the focus colour; Up and
  Down move between enabled rows, Home and End to the ends.
*/
export const ChoiceList = ({ choices, selectedId, onPick, 'aria-labelledby': labelledBy, initialRef, optionTestId = 'choice-list-option', compact = false, 'data-testid': testId }: ChoiceListProps) => {
  const list = useRef<HTMLDivElement>(null)
  const enabled = choices.filter((choice) => !choice.disabled)
  const first = enabled.find((choice) => choice.id === selectedId) ?? enabled[0]
  const radio = selectedId !== undefined

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const rows = [...(list.current?.querySelectorAll<HTMLButtonElement>('button:not([disabled])') ?? [])]
    const at = rows.indexOf(document.activeElement as HTMLButtonElement)
    const to = {
      ArrowDown: Math.min(rows.length - 1, at + 1),
      ArrowUp: Math.max(0, at - 1),
      Home: 0,
      End: rows.length - 1,
    }[event.key]
    if (to !== undefined && rows[to]) {
      event.preventDefault()
      rows[to].focus()
    }
  }

  return (
    <div ref={list} role="menu" aria-labelledby={labelledBy} onKeyDown={onKeyDown} data-testid={testId} data-slot="choice-list" className={`flex flex-col ${compact ? '' : 'gap-2xs'}`}>
      {choices.map((choice) => {
        const checked = choice.id === selectedId

        return (
          <button
            key={choice.id}
            ref={choice.id === first?.id ? initialRef : undefined}
            type="button"
            role={radio ? 'menuitemradio' : 'menuitem'}
            aria-checked={radio ? checked : undefined}
            disabled={choice.disabled}
            tabIndex={choice.id === first?.id ? 0 : -1}
            onClick={() => onPick(choice.id)}
            data-testid={optionTestId}
            data-option={choice.id}
            className={[
              'group flex w-full cursor-pointer items-center gap-s rounded-card border-0 bg-transparent px-s text-start text-text-body',
              compact ? 'min-h-[2.75rem] py-2xs' : 'min-h-[4rem] py-xs',
              'transition-colors duration-fast ease-standard hover:bg-surface-hover',
              'outline-none focus-visible:bg-focus focus-visible:text-ground',
              'disabled:cursor-default disabled:opacity-55 disabled:hover:bg-transparent',
            ].join(' ')}
          >
            <span className="flex min-w-0 flex-1 flex-col">
              <span className={`truncate font-text type-body font-medium group-focus-visible:font-semibold ${compact ? '' : 'md:text-(length:--cb-type-title-font-size) md:leading-[1.25]'}`}>{choice.label}</span>
              {choice.detail && <span className="truncate type-body-s text-text-soft group-focus-visible:text-ground">{choice.detail}</span>}
            </span>
            {choice.aside && (
              <span className={`shrink-0 type-body ${choice.asideTone ? asideTones[choice.asideTone] : 'text-text-soft'} group-focus-visible:text-ground`}>{choice.aside}</span>
            )}
            {checked && <Icon icon={CheckIcon} className={`shrink-0 text-label group-focus-visible:text-ground ${compact ? 'text-(length:--cb-type-title-font-size)' : 'text-(length:--cb-type-heading-font-size)'}`} />}
            {choice.chevron && <Icon icon={CaretRightIcon} className="shrink-0 text-text-soft group-focus-visible:text-ground rtl:-scale-x-100" />}
          </button>
        )
      })}
    </div>
  )
}
