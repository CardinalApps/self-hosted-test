import { useEffect, useId, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import clsx from 'clsx'

import useTickingMarker from './useTickingMarker'
import {
  OPTION_CAPTURE_KEYS,
  STEP_CAPTURE_KEYS,
  STEP_ENTRY_CAPTURE_KEYS,
  STEP_MODE_KEY,
  activeStepIndex,
  availableStepIndexes,
  hasCompleteStep,
  isMarkerBusy,
  isStepBackTarget,
  keyIntent,
  nextSelectableIndex,
  nextStepIndex,
  selectableIndexes,
  selectedIndex,
  shouldCaptureGlobalKey,
  stepKeyIntent,
} from './navigation'
import type { MiniWizardKeyIntent, MiniWizardMode, MiniWizardStepIntent } from './navigation'
import type {
  MiniWizardGlyphs,
  MiniWizardOptionHandler,
  MiniWizardProps,
  MiniWizardStep,
  MiniWizardStepStatus,
} from './types'

import './MiniWizard.css'

const DEFAULT_GLYPHS: Required<MiniWizardGlyphs> = {
  marker: '*',
  arrow: '←',
}

const STATUS_TEXT: Record<MiniWizardStepStatus, string> = {
  upcoming: 'Not started',
  current: 'Current step',
  pending: 'In progress',
  complete: 'Completed',
}

const FOCUS_ATTRIBUTE = 'data-mini-wizard-focus'

type OptionListProps = {
  step: MiniWizardStep,
  titleId: string,
  glyphs: Required<MiniWizardGlyphs>,
  tickMs: number,
  wrapSelection: boolean,
  confirmOnClick: boolean,
  captureKeys: boolean,
  mode: MiniWizardMode,
  /** Offers a key to the step list first. `true` means it was taken. */
  onWizardKey: (key: string) => boolean,
  onSelect?: MiniWizardOptionHandler,
  onConfirm?: MiniWizardOptionHandler,
}

const OptionList = ({
  step,
  titleId,
  glyphs,
  tickMs,
  wrapSelection,
  confirmOnClick,
  captureKeys,
  mode,
  onWizardKey,
  onSelect,
  onConfirm,
}: OptionListProps) => {
  const listRef = useRef<HTMLDivElement>(null)
  const options = step.options ?? []
  const current = selectedIndex(options, step.selectedOptionId)
  const busy = selectedIndex(options, step.busyOptionId)
  const [markerIndex, setMarkerInstant] = useTickingMarker(current, tickMs)

  // Roving tabindex: one tab stop for the whole list, on the selected row, or
  // on the first row that could take a selection when there is none yet.
  const tabStop = current >= 0 ? current : selectableIndexes(options)[0] ?? -1

  // The list is controlled, so a keypress moves the selection only once the
  // consumer has re-rendered. Focus follows it here rather than in the handler.
  useEffect(() => {
    const list = listRef.current
    if (!list || current < 0 || !list.contains(document.activeElement)) return

    const row = list.querySelector<HTMLElement>(`[data-index="${current}"]`)
    if (row && row !== document.activeElement) row.focus()
  }, [current])

  const runIntent = (intent: MiniWizardKeyIntent) => {
    if (intent === 'confirm') {
      const option = options[current]
      if (option && !option.disabled) onConfirm?.(option, step)
      return
    }

    const next = nextSelectableIndex(options, current, intent, wrapSelection)
    if (next < 0 || next === current) return

    setMarkerInstant(false)
    onSelect?.(options[next], step)
  }

  // Reached only when the keys are not being captured page-wide; the wizard's
  // own listener has them first otherwise.
  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (onWizardKey(event.key)) {
      event.preventDefault()
      return
    }

    // The step list has the keyboard, and the keys it does not use are inert
    // rather than falling through to a list the user has stepped away from.
    if (mode === 'steps') return

    const intent = keyIntent(event.key)
    if (!intent) return

    event.preventDefault()
    runIntent(intent)
  }

  // The listener is registered once and reads the current behaviour through a
  // ref, so a consumer rebuilding its steps array every render does not churn
  // through addEventListener/removeEventListener pairs.
  const runIntentRef = useRef(runIntent)
  useEffect(() => { runIntentRef.current = runIntent })

  const modeRef = useRef(mode)
  useEffect(() => { modeRef.current = mode })

  useEffect(() => {
    if (!captureKeys) return

    const onDocumentKeyDown = (event: globalThis.KeyboardEvent) => {
      if (modeRef.current === 'steps') return
      if (!shouldCaptureGlobalKey(event, OPTION_CAPTURE_KEYS)) return

      // Capturing on the way down and stopping here makes this the only owner
      // of these keys: the list's own onKeyDown never sees them, so a press
      // inside the list is handled once, by this path.
      event.preventDefault()
      event.stopPropagation()

      const intent = keyIntent(event.key)
      if (intent) runIntentRef.current(intent)
    }

    document.addEventListener('keydown', onDocumentKeyDown, true)
    return () => document.removeEventListener('keydown', onDocumentKeyDown, true)
  }, [captureKeys])

  return (
    <div
      ref={listRef}
      className="mini-wizard-options"
      role="listbox"
      aria-labelledby={titleId}
      tabIndex={tabStop < 0 ? 0 : undefined}
      {...(tabStop < 0 ? { [FOCUS_ATTRIBUTE]: 'true' } : {})}
      onKeyDown={handleKeyDown}
    >
      {options.map((option, index) => (
        <button
          key={option.id}
          type="button"
          role="option"
          className="mini-wizard-option mini-wizard-row"
          data-index={index}
          aria-selected={index === current}
          aria-disabled={option.disabled || undefined}
          aria-busy={index === busy || undefined}
          tabIndex={index === tabStop ? 0 : -1}
          {...(index === tabStop ? { [FOCUS_ATTRIBUTE]: 'true' } : {})}
          onClick={() => {
            if (option.disabled) return
            setMarkerInstant(true)
            if (index !== current) onSelect?.(option, step)
            if (confirmOnClick) onConfirm?.(option, step)
          }}
        >
          <span className="mini-wizard-marker-cell" aria-hidden="true">
            {index === markerIndex
              ? (
                <span
                  className={clsx(
                    'mini-wizard-marker',
                    isMarkerBusy(index, markerIndex, busy) && 'mini-wizard-marker-busy',
                  )}
                >
                  {glyphs.marker}
                </span>
              )
              : <span className="mini-wizard-marker-ghost">{glyphs.marker}</span>
            }
          </span>
          <span className="mini-wizard-option-label">{option.label}</span>
          {option.meta && <span className="mini-wizard-option-meta">{option.meta}</span>}
        </button>
      ))}
    </div>
  )
}

/**
 * A multi-step walkthrough drawn as a vertical tree of dotted rules. Completed
 * steps collapse to a one-line summary, the current step is expanded, and
 * upcoming steps are titles alone. A step can hold a selection list that is
 * driven by the arrow keys and by the pointer, or any content at all.
 *
 * The wizard is entirely controlled. It holds no selection and advances no
 * step: it reports what the user did through `onSelect` and `onConfirm`, and
 * draws whatever the `steps` array says.
 */
const MiniWizard = ({
  steps,
  onSelect,
  onConfirm,
  onStepActivate,
  label = 'Walkthrough',
  autoFocus = true,
  confirmOnClick = true,
  captureKeys = true,
  wrapSelection = true,
  tickMs = 70,
  glyphs,
  className,
  style,
}: MiniWizardProps) => {
  const rootRef = useRef<HTMLDivElement>(null)
  const everFocused = useRef(false)
  const instanceId = useId()
  const resolvedGlyphs = { ...DEFAULT_GLYPHS, ...glyphs }
  const activeIndex = activeStepIndex(steps)
  const activeId = steps[activeIndex]?.id

  const [mode, setMode] = useState<MiniWizardMode>('options')
  const [cursor, setCursor] = useState(-1)

  const canStepBack = !!onStepActivate
  const stepBackReady = canStepBack && hasCompleteStep(steps)

  // The step list is a place to stand, not a selection to hold: a steps array
  // that moved underneath it puts the cursor back on the step the user is on.
  const stepCursor = availableStepIndexes(steps).includes(cursor) ? cursor : activeIndex
  const inStepMode = mode === 'steps' && stepBackReady

  // Whatever the user did in the step list, opening a new step ends it.
  useEffect(() => { setMode('options') }, [activeId])

  useEffect(() => {
    const root = rootRef.current
    if (!autoFocus || !root) return

    const active = document.activeElement
    const inside = !!active && root.contains(active)
    const loose = !active || active === document.body

    // The wizard asks for focus, it does not take it: once the user has put
    // focus somewhere else on the page, a step change leaves it there.
    if (everFocused.current && !inside && !loose) return

    const target = root.querySelector<HTMLElement>(`[${FOCUS_ATTRIBUTE}="true"]`) ?? root
    if (target !== active) target.focus()
  }, [autoFocus, activeId])

  const goBackTo = (step: MiniWizardStep) => {
    setMode('options')
    onStepActivate?.(step)
  }

  const runStepIntent = (intent: MiniWizardStepIntent) => {
    if (intent === 'cancel') {
      setMode('options')
      return
    }

    if (intent === 'confirm') {
      if (isStepBackTarget(steps, stepCursor)) goBackTo(steps[stepCursor])
      else setMode('options')
      return
    }

    const next = nextStepIndex(steps, stepCursor, intent, wrapSelection)
    if (next >= 0) setCursor(next)
  }

  /*
   * The step list's half of the keyboard. It answers to keys the option list
   * never sees and vice versa, which is what lets the two live as separate
   * listeners on the same document without fighting over a press.
   */
  const runWizardKey = (key: string): boolean => {
    if (!stepBackReady) return false

    if (!inStepMode) {
      if (key !== STEP_MODE_KEY) return false
      setCursor(activeIndex)
      setMode('steps')
      return true
    }

    const intent = stepKeyIntent(key)
    if (!intent) return false

    runStepIntent(intent)
    return true
  }

  const runWizardKeyRef = useRef(runWizardKey)
  useEffect(() => { runWizardKeyRef.current = runWizardKey })

  useEffect(() => {
    if (!captureKeys || !stepBackReady) return

    const keys = inStepMode ? STEP_CAPTURE_KEYS : STEP_ENTRY_CAPTURE_KEYS

    const onDocumentKeyDown = (event: globalThis.KeyboardEvent) => {
      if (!shouldCaptureGlobalKey(event, keys)) return

      event.preventDefault()
      event.stopPropagation()
      runWizardKeyRef.current(event.key)
    }

    document.addEventListener('keydown', onDocumentKeyDown, true)
    return () => document.removeEventListener('keydown', onDocumentKeyDown, true)
  }, [captureKeys, stepBackReady, inStepMode])

  /*
   * Where the arrow sits. It is the wizard's one "you are here", so in the step
   * list it leads with the cursor and the step the user came from keeps a
   * dimmed copy rather than losing its mark entirely.
   */
  const arrowState = (index: number, status: MiniWizardStepStatus) => {
    if (inStepMode && index === stepCursor) return 'active'
    if (index === activeIndex) return inStepMode ? 'muted' : 'active'
    if (canStepBack && status === 'complete') return 'ghost'
    return null
  }

  /*
   * Every row the branch draws a connector to is a direct child of the branch,
   * or a row of a single option list nested one level inside it. The CSS that
   * terminates the trunk at the last row selects for exactly those two shapes,
   * so a third level of nesting here would leave the trunk running past its end.
   */
  const renderBody = (step: MiniWizardStep, titleId: string) => {
    const status = step.status ?? 'upcoming'

    if (status === 'upcoming') return null

    if (status === 'complete') {
      if (!step.summary) return null
      return (
        <div className="mini-wizard-branch">
          <p className="mini-wizard-line mini-wizard-row">
            <span className="mini-wizard-summary">{step.summary}</span>
          </p>
        </div>
      )
    }

    if (!step.options && !step.content && status !== 'pending') return null

    return (
      <div className="mini-wizard-branch">
        {step.options && (
          step.options.length
            ? (
              <OptionList
                step={step}
                titleId={titleId}
                glyphs={resolvedGlyphs}
                tickMs={tickMs}
                wrapSelection={wrapSelection}
                confirmOnClick={confirmOnClick}
                captureKeys={captureKeys}
                mode={inStepMode ? 'steps' : 'options'}
                onWizardKey={runWizardKey}
                onSelect={onSelect}
                onConfirm={onConfirm}
              />
            )
            : (
              <p className="mini-wizard-line mini-wizard-row">
                <span className="mini-wizard-empty">{step.emptyLabel ?? 'Nothing to choose from'}</span>
              </p>
            )
        )}
        {step.content && <div className="mini-wizard-content mini-wizard-row">{step.content}</div>}
        {status === 'pending' && (
          <p className="mini-wizard-line mini-wizard-row" role="status">
            <span className="mini-wizard-pulse" aria-hidden="true">{resolvedGlyphs.marker}</span>
            <span className="mini-wizard-pending">{step.pendingLabel ?? 'Working...'}</span>
          </p>
        )}
      </div>
    )
  }

  return (
    <div
      ref={rootRef}
      className={clsx('mini-wizard', className)}
      style={style}
      role="group"
      aria-label={label}
      tabIndex={-1}
      onFocus={() => { everFocused.current = true }}
    >
      <ol className="mini-wizard-steps" role="list">
        {steps.map((step, index) => {
          const status = step.status ?? 'upcoming'
          const titleId = `mini-wizard-${instanceId}-${step.id}`
          const arrow = arrowState(index, status)
          const goBack = canStepBack && status === 'complete'

          return (
            <li
              key={step.id}
              className="mini-wizard-step"
              data-status={status}
              data-cursor={inStepMode && index === stepCursor ? 'true' : undefined}
              aria-current={index === activeIndex ? 'step' : undefined}
              aria-busy={status === 'pending' || undefined}
            >
              <p className="mini-wizard-line">
                {goBack
                  ? (
                    <button
                      type="button"
                      className="mini-wizard-title mini-wizard-title-back"
                      id={titleId}
                      onClick={() => goBackTo(step)}
                    >
                      {step.title}
                      <span className="mini-wizard-sr">{` ${STATUS_TEXT[status]}. Go back to this step.`}</span>
                    </button>
                  )
                  : (
                    <>
                      <span className="mini-wizard-title" id={titleId}>{step.title}</span>
                      <span className="mini-wizard-sr">{STATUS_TEXT[status]}</span>
                    </>
                  )
                }
                {arrow && (
                  <span className="mini-wizard-arrow" data-state={arrow} aria-hidden="true">
                    {resolvedGlyphs.arrow}
                  </span>
                )}
              </p>
              {renderBody(step, titleId)}
            </li>
          )
        })}
      </ol>
      {/* Focus stays on the options while the step list is open, so the move
          from step to step is only heard if it is said. */}
      {inStepMode && steps[stepCursor] && (
        <p className="mini-wizard-sr" role="status">
          {steps[stepCursor].title}.
          {isStepBackTarget(steps, stepCursor)
            ? ' Press Enter to go back to this step.'
            : ' Current step. Press Enter to stay here.'}
        </p>
      )}
    </div>
  )
}

export default MiniWizard
