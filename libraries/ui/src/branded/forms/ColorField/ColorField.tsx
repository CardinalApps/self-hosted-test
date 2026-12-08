import { useEffect, useState } from 'react'

import { ArtworkColor, safeColor } from '../../media/ArtworkColor'
import { cn, ring } from '../recipes'

export type ColorFieldProps = {
  // Any CSS colour: `#rrggbb`, `#rrggbbaa`, `rgb(…)`.
  value: string,
  // Called with the new colour once it settles: as the picker moves, or when the typed value is entered.
  onCommit: (value: string) => void,
  // Takes colours with transparency. The picker can't show those, so the colour is typed.
  alpha?: boolean,
  'aria-labelledby'?: string,
  'data-testid'?: string,
}

const HEX6 = /^#[0-9a-f]{6}$/i

const isColor = (value: string) => typeof CSS !== 'undefined' && CSS.supports('color', value)

// The typed value: quiet text at rest, a field once hovered or focused. One width for every colour, so a column of them lines up.
const field = cn(
  'h-[2.75rem] w-[14ch] min-w-0 border-0 border-b-(length:--cb-rule-row) border-solid border-transparent bg-transparent px-2xs',
  'type-body-s text-text [font-variant-numeric:tabular-nums]',
  'hover:border-rule focus-visible:border-text transition-colors duration-fast ease-standard motion-reduce:transition-none',
  ring,
  'data-invalid:border-status-bad',
)

/**
 * A colour, picked from the system's colour picker through its swatch or typed as hex. A typed
 * value that isn't a colour is not handed on; the field shows what it was.
 */
export const ColorField = ({ value, onCommit, alpha = false, 'aria-labelledby': labelledBy, 'data-testid': testId }: ColorFieldProps) => {
  const [draft, setDraft] = useState(value)

  useEffect(() => setDraft(value), [value])

  const invalid = draft.trim() !== '' && !isColor(draft.trim())

  const commit = () => {
    const next = draft.trim()
    if (!next || !isColor(next)) {
      setDraft(value)
      return
    }
    if (next !== value) {
      onCommit(next)
    }
  }

  return (
    <span data-slot="color-field" className="flex items-center gap-2xs">
      <ArtworkColor color={safeColor(value)} className="contents">
        <label className="relative flex size-[2rem] shrink-0 cursor-pointer border-solid border-(length:--cb-rule-row) border-rule bg-(--artwork,transparent) has-[:focus-visible]:outline-solid has-[:focus-visible]:outline-(length:--cb-interaction-focus-width) has-[:focus-visible]:outline-offset-(length:--cb-interaction-focus-offset) has-[:focus-visible]:outline-(color:--cb-interaction-focus-outline)">
          {!alpha && (
            <input
              type="color"
              aria-labelledby={labelledBy}
              value={HEX6.test(value) ? value : '#000000'}
              onChange={(event) => onCommit(event.target.value)}
              data-testid={testId ? `${testId}-picker` : undefined}
              className="absolute inset-0 size-full cursor-pointer opacity-0"
            />
          )}
        </label>
      </ArtworkColor>
      <input
        type="text"
        spellCheck={false}
        autoComplete="off"
        aria-labelledby={labelledBy}
        aria-invalid={invalid || undefined}
        data-invalid={invalid || undefined}
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault()
            commit()
          }
        }}
        data-testid={testId}
        className={field}
      />
    </span>
  )
}
