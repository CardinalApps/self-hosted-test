import type { CSSProperties, ReactNode } from 'react'

/**
 * Where a step sits in the walkthrough.
 *
 * The consumer owns this value; the wizard never advances itself.
 *
 * - `upcoming` - not reached yet. Collapses to its title and holds nothing
 *   interactive.
 * - `current` - the step the user is working on. Expanded.
 * - `pending` - the current step, busy with work the user is waiting on.
 *   Expanded, and marked busy for assistive technology.
 * - `complete` - finished. Collapses to its one-line summary.
 */
export type MiniWizardStepStatus = 'upcoming' | 'current' | 'pending' | 'complete'

/** One selectable row inside a step. */
export type MiniWizardOption = {
  /** Identity of the row. Unique within its step. */
  id: string,
  /** The row's text. */
  label: string,
  /**
   * Trailing text shown after the label, dimmed and right-aligned, for things
   * like "[Active now]". Rendered verbatim, so any brackets or punctuation are
   * yours to supply.
   */
  meta?: string,
  /** Skipped by the keyboard, ignored by clicks, and dimmed. */
  disabled?: boolean,
}

/** One node of the wizard's vertical tree. */
export type MiniWizardStep = {
  /** Identity of the step. Unique within the wizard. */
  id: string,
  /** The step's heading, shown in every status. */
  title: string,
  /** Defaults to `upcoming`. */
  status?: MiniWizardStepStatus,
  /** The one line the step collapses to once its status is `complete`. */
  summary?: ReactNode,
  /**
   * Turns the step into a selection list. An empty array renders `emptyLabel`
   * instead of a list, which is how a step that found nothing should be
   * expressed - omit `options` entirely only when the step is not a selection.
   */
  options?: MiniWizardOption[],
  /** Which of `options` carries the marker. */
  selectedOptionId?: string,
  /**
   * Which of `options` is busy with work the user is waiting on, having just
   * committed to that row. Its marker ticks over like a clock hand instead of
   * resting, and the row is busy to assistive technology.
   *
   * This is the row-sized version of the `pending` status: use `pending` when
   * the whole step is working and the list is not the thing to look at, and
   * this when the list stays and one row of it is the thing the user is
   * watching.
   *
   * Ticking is a state of the marker rather than a second mark of its own, so
   * it shows only while this row is also the one holding the marker - a row
   * the marker is still travelling toward waits its turn.
   */
  busyOptionId?: string,
  /** Arbitrary content for a step that is not (or not only) a selection. */
  content?: ReactNode,
  /** The line shown while the status is `pending`. Defaults to "Working...". */
  pendingLabel?: string,
  /** The line shown in place of an empty `options` array. */
  emptyLabel?: string,
}

/**
 * The characters drawn alongside the tree. The tree's own branches are CSS
 * rules rather than text, so they are not among them.
 */
export type MiniWizardGlyphs = {
  /** Marks the selected option, and pulses on a pending step. Defaults to `*`. */
  marker?: string,
  /**
   * Trails the title of the step being worked on, and of the step the user is
   * about to go back to. Defaults to a left arrow.
   */
  arrow?: string,
}

export type MiniWizardOptionHandler = (option: MiniWizardOption, step: MiniWizardStep) => void

export type MiniWizardStepHandler = (step: MiniWizardStep) => void

export type MiniWizardProps = {
  /** The steps, in the order they are walked. */
  steps: MiniWizardStep[],
  /**
   * The selection moved - by arrow key, or by a click on a row. Update the
   * step's `selectedOptionId` from this; the wizard holds no selection of its
   * own.
   */
  onSelect?: MiniWizardOptionHandler,
  /**
   * The user committed to a row, by pressing Enter or Space on it or (with
   * `confirmOnClick`) by clicking it. Read the option from the argument rather
   * than from state: a click reports the selection and the commitment in the
   * same tick, so state has not caught up yet.
   */
  onConfirm?: MiniWizardOptionHandler,
  /**
   * The user asked to go back to a step they had already finished, by clicking
   * its title or by picking it out of the step list (ArrowLeft from the
   * options, then the arrow keys and Enter).
   *
   * Supplying this handler is what turns step-back on. Without it, finished
   * titles stay plain text, ArrowLeft is left to the page, and the wizard
   * behaves exactly as it did before.
   *
   * Reopening the step is the consumer's job, because only the consumer knows
   * what the work of the later steps was worth: rewrite the step's status to
   * `current`, and decide for each step after it whether its answer survives
   * (leave the data and set the status back to `upcoming`) or is invalidated by
   * the change the user is about to make (clear it as well). The wizard never
   * rewrites a status, and it will not fire this for the step the user is
   * already on - committing on that one only closes the step list.
   *
   * The step is passed by value from the current `steps` array; read its `id`
   * rather than holding on to the object.
   */
  onStepActivate?: MiniWizardStepHandler,
  /** Accessible name for the wizard as a whole. */
  label?: string,
  /**
   * Pull keyboard focus to the wizard on mount and whenever the current step
   * changes, so the user's first keystroke reaches it. Focus is never taken
   * from something outside the wizard that the user has already focused.
   */
  autoFocus?: boolean,
  /** A click both selects a row and commits to it. */
  confirmOnClick?: boolean,
  /**
   * Let ArrowUp, ArrowDown and Enter drive the open selection list from
   * anywhere on the page, not only from inside the wizard. These three are
   * taken on the way down and stopped, so a press reaches the wizard even when
   * it would otherwise have activated whatever else is focused - which is the
   * point, and the reason this is worth turning off for a screen that has its
   * own use for Enter.
   *
   * With `onStepActivate` supplied, ArrowLeft joins them - and while the step
   * list is open, so do ArrowRight and Escape, which close it again.
   *
   * A keystroke aimed at an `input`, `textarea`, `select` or editable region is
   * never taken, nor is one carrying a meta, ctrl or alt modifier, nor one
   * another handler has already claimed. Space, Home and End are never taken
   * globally: they scroll. The listener exists only while a step is showing a
   * selection list.
   */
  captureKeys?: boolean,
  /** Arrowing off either end of a selection list continues at the other end. */
  wrapSelection?: boolean,
  /**
   * Milliseconds the marker spends on each row it passes through on its way to
   * a keyboard-driven selection. `0` moves it in one jump, as does a
   * reduced-motion preference. A click never travels: the pointer has already
   * said where the marker is going.
   */
  tickMs?: number,
  /** Overrides for the characters drawn alongside the tree. */
  glyphs?: MiniWizardGlyphs,
  className?: string,
  style?: CSSProperties,
}
