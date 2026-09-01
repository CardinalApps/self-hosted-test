import type { MiniWizardOption, MiniWizardStep, MiniWizardStepStatus } from './types'

/**
 * Which list the keyboard is driving. The wizard opens on its options and the
 * user reaches the step list from there, so `options` is always the way back.
 */
export type MiniWizardMode = 'options' | 'steps'

/** What a keypress means to a selection list. */
export type MiniWizardKeyIntent = 'previous' | 'next' | 'first' | 'last' | 'confirm'

const KEY_INTENTS: Record<string, MiniWizardKeyIntent> = {
  ArrowUp: 'previous',
  ArrowDown: 'next',
  Home: 'first',
  End: 'last',
  Enter: 'confirm',
  ' ': 'confirm',
}

/**
 * Translates a `KeyboardEvent.key` into an intent, or `null` for the keys the
 * wizard leaves to the page.
 */
export const keyIntent = (key: string): MiniWizardKeyIntent | null => KEY_INTENTS[key] ?? null

/** What a keypress means to the step list. */
export type MiniWizardStepIntent = 'previous' | 'next' | 'confirm' | 'cancel'

const STEP_KEY_INTENTS: Record<string, MiniWizardStepIntent> = {
  ArrowUp: 'previous',
  ArrowDown: 'next',
  Enter: 'confirm',
  ' ': 'confirm',
  ArrowRight: 'cancel',
  Escape: 'cancel',
}

/** The key that hands the keyboard from a step's options up to the step list. */
export const STEP_MODE_KEY = 'ArrowLeft'

/**
 * Translates a `KeyboardEvent.key` into a step-list intent. `cancel` is the
 * mirror of the key that opened the list, plus the Escape a user will reach for
 * anyway.
 */
export const stepKeyIntent = (key: string): MiniWizardStepIntent | null => STEP_KEY_INTENTS[key] ?? null

/**
 * The step the user is on, or `-1` when every step is upcoming or complete.
 * The first `current`/`pending` step wins, so a malformed list of steps still
 * resolves to one active step rather than several.
 */
export const activeStepIndex = (steps: MiniWizardStep[]): number =>
  steps.findIndex((step) => step.status === 'current' || step.status === 'pending')

const statusOf = (step: MiniWizardStep): MiniWizardStepStatus => step.status ?? 'upcoming'

/**
 * The steps the step selection is allowed to land on: the ones already
 * finished, plus the one the user is on. Never a step beyond it - going back
 * over your own history is the point, skipping forward past unfinished work is
 * not. A wizard whose steps are all complete offers all of them.
 */
export const availableStepIndexes = (steps: MiniWizardStep[]): number[] => {
  const active = activeStepIndex(steps)
  const limit = active < 0 ? steps.length - 1 : active

  return steps.reduce<number[]>((indexes, step, index) => {
    if (index <= limit && (index === active || statusOf(step) === 'complete')) indexes.push(index)
    return indexes
  }, [])
}

/**
 * Whether committing on this step means going back to it. Committing on the
 * step the user is already on means nothing but leaving the step list.
 */
export const isStepBackTarget = (steps: MiniWizardStep[], index: number): boolean => {
  const step = steps[index]
  return !!step && statusOf(step) === 'complete'
}

/** Whether there is any finished step to go back to. */
export const hasCompleteStep = (steps: MiniWizardStep[]): boolean =>
  steps.some((step) => statusOf(step) === 'complete')

/** The indexes of the rows a selection is allowed to land on. */
export const selectableIndexes = (options: MiniWizardOption[] = []): number[] =>
  options.reduce<number[]>((indexes, option, index) => {
    if (!option.disabled) indexes.push(index)
    return indexes
  }, [])

/** Where the selection currently sits, or `-1` when nothing is selected. */
export const selectedIndex = (options: MiniWizardOption[] = [], selectedOptionId?: string): number =>
  selectedOptionId === undefined ? -1 : options.findIndex((option) => option.id === selectedOptionId)

/**
 * Whether the marker drawn on a row should be the ticking one. Busyness is a
 * state of the marker rather than a mark of its own, so a busy row the marker
 * has not reached yet - or has already left - draws nothing extra, and the list
 * never shows two lit markers at once.
 */
export const isMarkerBusy = (index: number, markerIndex: number, busyIndex: number): boolean =>
  index >= 0 && index === markerIndex && index === busyIndex

/** One place forward or back through a list of allowed indexes. */
const moveWithin = (available: number[], position: number, forward: boolean, wrap: boolean): number => {
  const first = available[0]
  const last = available[available.length - 1]
  const moved = forward ? position + 1 : position - 1

  if (moved < 0) return wrap ? last : first
  if (moved >= available.length) return wrap ? first : last

  return available[moved]
}

/**
 * Where an intent lands the selection, or `-1` when there is nothing to land
 * on. Disabled rows are passed over, including the one the selection started
 * on if a step disabled it underneath the user.
 */
export const nextSelectableIndex = (
  options: MiniWizardOption[] = [],
  from: number,
  intent: MiniWizardKeyIntent,
  wrap = true,
): number => {
  const available = selectableIndexes(options)
  if (!available.length) return -1

  const first = available[0]
  const last = available[available.length - 1]

  if (intent === 'first') return first
  if (intent === 'last') return last
  if (intent !== 'next' && intent !== 'previous') return from

  const position = available.indexOf(from)

  if (position === -1) {
    if (from < 0) return intent === 'next' ? first : last

    const after = available.find((index) => index > from)
    const before = available.filter((index) => index < from).pop()

    if (intent === 'next') return after ?? (wrap ? first : last)
    return before ?? (wrap ? last : first)
  }

  return moveWithin(available, position, intent === 'next', wrap)
}

/**
 * Where an intent lands the step selection, or `-1` when there is no step to
 * land on. An intent that does not move it leaves it where it was, and a
 * selection that is no longer available restarts from the near end.
 */
export const nextStepIndex = (
  steps: MiniWizardStep[],
  from: number,
  intent: MiniWizardStepIntent,
  wrap = true,
): number => {
  const available = availableStepIndexes(steps)
  if (!available.length) return -1

  if (intent !== 'next' && intent !== 'previous') return from

  const position = available.indexOf(from)
  if (position === -1) return intent === 'next' ? available[0] : available[available.length - 1]

  return moveWithin(available, position, intent === 'next', wrap)
}

/** One row of travel toward `to`. */
export const stepToward = (from: number, to: number): number => {
  if (from === to) return to
  return from < to ? from + 1 : from - 1
}

/*
 * Global key capture.
 *
 * The wizard can take a few keys from the whole page rather than only from its
 * own focused list. Space, Home and End are deliberately not among them: they
 * scroll, and a component that swallows page scrolling from wherever the user
 * happens to be standing is a bug, not a feature.
 *
 * Which few depends on what the wizard can act on at that moment, which is why
 * each caller passes its own set. Escape is the reason this is not one list:
 * page-wide it belongs to whatever the user has open, so the wizard only takes
 * it while the step list it closes is the thing holding the keyboard.
 */
export const OPTION_CAPTURE_KEYS: ReadonlySet<string> = new Set(['ArrowUp', 'ArrowDown', 'Enter'])

/** Reaching the step list. Only worth taking while there is a step to go back to. */
export const STEP_ENTRY_CAPTURE_KEYS: ReadonlySet<string> = new Set([STEP_MODE_KEY])

/** Driving and leaving the step list. */
export const STEP_CAPTURE_KEYS: ReadonlySet<string> = new Set(['ArrowUp', 'ArrowDown', 'Enter', 'ArrowRight', 'Escape'])

const EDITABLE_SELECTOR = 'input, textarea, select, [contenteditable]:not([contenteditable="false"])'

/** Whether this key is one the wizard may take from the rest of the page. */
export const isGlobalCaptureKey = (key: string, keys: ReadonlySet<string> = OPTION_CAPTURE_KEYS): boolean =>
  keys.has(key)

/**
 * Whether the keystroke belongs to something the user is typing into. Checks
 * ancestors too, so a span inside a rich text editor counts as editable.
 */
export const isEditableTarget = (target: EventTarget | null): boolean => {
  if (!(target instanceof Element)) return false
  return !!target.closest(EDITABLE_SELECTOR)
}

/** The part of a keydown event the capture decision is made from. */
export type MiniWizardCaptureEvent = {
  key: string,
  defaultPrevented: boolean,
  metaKey: boolean,
  ctrlKey: boolean,
  altKey: boolean,
  target: EventTarget | null,
}

/**
 * Whether a page-wide keydown should be taken over by the wizard. A keystroke
 * another handler has already claimed is left alone, which is also what keeps
 * two mounted wizards - and the wizard's own two listeners - from both acting
 * on one press.
 */
export const shouldCaptureGlobalKey = (
  event: MiniWizardCaptureEvent,
  keys: ReadonlySet<string> = OPTION_CAPTURE_KEYS,
): boolean => {
  if (!isGlobalCaptureKey(event.key, keys)) return false
  if (event.defaultPrevented) return false
  if (event.metaKey || event.ctrlKey || event.altKey) return false
  return !isEditableTarget(event.target)
}
