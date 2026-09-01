import { describe, it, expect } from 'vitest'

import {
  STEP_CAPTURE_KEYS,
  STEP_ENTRY_CAPTURE_KEYS,
  STEP_MODE_KEY,
  keyIntent,
  stepKeyIntent,
  activeStepIndex,
  availableStepIndexes,
  hasCompleteStep,
  isMarkerBusy,
  isStepBackTarget,
  nextStepIndex,
  selectableIndexes,
  selectedIndex,
  nextSelectableIndex,
  stepToward,
  isGlobalCaptureKey,
  isEditableTarget,
  shouldCaptureGlobalKey,
} from './navigation'
import type { MiniWizardOption, MiniWizardStep } from './types'

const options = (...labels: string[]): MiniWizardOption[] =>
  labels.map((label) => ({
    id: label.replace('!', ''),
    label: label.replace('!', ''),
    disabled: label.startsWith('!'),
  }))

const step = (id: string, status?: MiniWizardStep['status']): MiniWizardStep => ({ id, title: id, status })

describe('keyIntent', () => {
  it('maps the vertical arrows onto the selection', () => {
    expect(keyIntent('ArrowUp')).toBe('previous')
    expect(keyIntent('ArrowDown')).toBe('next')
  })

  it('maps Home and End onto the ends of the list', () => {
    expect(keyIntent('Home')).toBe('first')
    expect(keyIntent('End')).toBe('last')
  })

  it('treats Enter and Space as committing to the selection', () => {
    expect(keyIntent('Enter')).toBe('confirm')
    expect(keyIntent(' ')).toBe('confirm')
  })

  it('leaves every other key to the page', () => {
    expect(keyIntent('ArrowLeft')).toBeNull()
    expect(keyIntent('Tab')).toBeNull()
    expect(keyIntent('Escape')).toBeNull()
    expect(keyIntent('a')).toBeNull()
  })
})

describe('activeStepIndex', () => {
  it('finds the current step', () => {
    expect(activeStepIndex([step('a', 'complete'), step('b', 'current'), step('c')])).toBe(1)
  })

  it('counts a pending step as the one the user is on', () => {
    expect(activeStepIndex([step('a', 'complete'), step('b', 'pending')])).toBe(1)
  })

  it('has no active step once every step is complete', () => {
    expect(activeStepIndex([step('a', 'complete'), step('b', 'complete')])).toBe(-1)
  })

  it('has no active step before any step is opened', () => {
    expect(activeStepIndex([step('a'), step('b')])).toBe(-1)
  })

  // Two active steps is a consumer bug, but it must still render as one wizard
  it('resolves to a single step when more than one claims to be active', () => {
    expect(activeStepIndex([step('a', 'current'), step('b', 'pending')])).toBe(0)
  })

  it('handles an empty wizard', () => {
    expect(activeStepIndex([])).toBe(-1)
  })
})

describe('selectableIndexes', () => {
  it('lists the rows that are not disabled', () => {
    expect(selectableIndexes(options('one', '!two', 'three'))).toEqual([0, 2])
  })

  it('is empty when every row is disabled', () => {
    expect(selectableIndexes(options('!one', '!two'))).toEqual([])
  })

  it('tolerates a step with no options at all', () => {
    expect(selectableIndexes()).toEqual([])
    expect(selectableIndexes([])).toEqual([])
  })
})

describe('selectedIndex', () => {
  it('locates the selected row', () => {
    expect(selectedIndex(options('one', 'two', 'three'), 'two')).toBe(1)
  })

  it('reports nothing selected when no id is given', () => {
    expect(selectedIndex(options('one', 'two'))).toBe(-1)
  })

  it('reports nothing selected when the id is stale', () => {
    expect(selectedIndex(options('one', 'two'), 'gone')).toBe(-1)
  })
})

describe('isMarkerBusy', () => {
  it('ticks the marker on the row that is both marked and busy', () => {
    expect(isMarkerBusy(2, 2, 2)).toBe(true)
  })

  it('leaves a busy row alone until the marker gets there', () => {
    expect(isMarkerBusy(2, 1, 2)).toBe(false)
    expect(isMarkerBusy(1, 1, 2)).toBe(false)
  })

  it('ticks nothing when no row is busy', () => {
    expect(isMarkerBusy(0, 0, -1)).toBe(false)
  })

  it('ticks nothing when the marker is nowhere', () => {
    expect(isMarkerBusy(-1, -1, -1)).toBe(false)
  })
})

describe('nextSelectableIndex', () => {
  const four = options('one', 'two', 'three', 'four')

  it('walks one row at a time', () => {
    expect(nextSelectableIndex(four, 1, 'next')).toBe(2)
    expect(nextSelectableIndex(four, 1, 'previous')).toBe(0)
  })

  it('jumps to the ends', () => {
    expect(nextSelectableIndex(four, 2, 'first')).toBe(0)
    expect(nextSelectableIndex(four, 2, 'last')).toBe(3)
  })

  it('wraps around both ends by default', () => {
    expect(nextSelectableIndex(four, 3, 'next')).toBe(0)
    expect(nextSelectableIndex(four, 0, 'previous')).toBe(3)
  })

  it('stops at both ends when wrapping is off', () => {
    expect(nextSelectableIndex(four, 3, 'next', false)).toBe(3)
    expect(nextSelectableIndex(four, 0, 'previous', false)).toBe(0)
  })

  it('starts at the near end when nothing is selected yet', () => {
    expect(nextSelectableIndex(four, -1, 'next')).toBe(0)
    expect(nextSelectableIndex(four, -1, 'previous')).toBe(3)
  })

  it('passes over disabled rows', () => {
    const list = options('one', '!two', '!three', 'four')
    expect(nextSelectableIndex(list, 0, 'next')).toBe(3)
    expect(nextSelectableIndex(list, 3, 'previous')).toBe(0)
  })

  it('lands on the nearest enabled row at each end', () => {
    const list = options('!one', 'two', 'three', '!four')
    expect(nextSelectableIndex(list, 2, 'next')).toBe(1)
    expect(nextSelectableIndex(list, 2, 'last')).toBe(2)
    expect(nextSelectableIndex(list, 1, 'first')).toBe(1)
  })

  it('steps off a row that was disabled underneath the selection', () => {
    const list = options('one', '!two', 'three')
    expect(nextSelectableIndex(list, 1, 'next')).toBe(2)
    expect(nextSelectableIndex(list, 1, 'previous')).toBe(0)
  })

  it('wraps off a disabled row at the edge of the list', () => {
    const list = options('one', 'two', '!three')
    expect(nextSelectableIndex(list, 2, 'next')).toBe(0)
    expect(nextSelectableIndex(list, 2, 'next', false)).toBe(1)
  })

  it('has nowhere to go when nothing is selectable', () => {
    expect(nextSelectableIndex(options('!one', '!two'), 0, 'next')).toBe(-1)
    expect(nextSelectableIndex([], -1, 'next')).toBe(-1)
    expect(nextSelectableIndex(undefined, -1, 'first')).toBe(-1)
  })

  it('leaves the selection alone for an intent that does not move it', () => {
    expect(nextSelectableIndex(four, 2, 'confirm')).toBe(2)
  })

  it('stays put in a list of one', () => {
    const one = options('only')
    expect(nextSelectableIndex(one, 0, 'next')).toBe(0)
    expect(nextSelectableIndex(one, 0, 'previous')).toBe(0)
  })
})

describe('stepKeyIntent', () => {
  it('maps the vertical arrows onto the step selection', () => {
    expect(stepKeyIntent('ArrowUp')).toBe('previous')
    expect(stepKeyIntent('ArrowDown')).toBe('next')
  })

  it('treats Enter and Space as committing to the step', () => {
    expect(stepKeyIntent('Enter')).toBe('confirm')
    expect(stepKeyIntent(' ')).toBe('confirm')
  })

  it('closes the step list with the mirror of the key that opened it, and with Escape', () => {
    expect(STEP_MODE_KEY).toBe('ArrowLeft')
    expect(stepKeyIntent('ArrowRight')).toBe('cancel')
    expect(stepKeyIntent('Escape')).toBe('cancel')
  })

  it('leaves the keys that only mean something to a list of options', () => {
    expect(stepKeyIntent('Home')).toBeNull()
    expect(stepKeyIntent('End')).toBeNull()
    expect(stepKeyIntent('Tab')).toBeNull()
  })
})

describe('availableStepIndexes', () => {
  it('offers the finished steps and the one the user is on', () => {
    const steps = [step('a', 'complete'), step('b', 'complete'), step('c', 'current'), step('d')]
    expect(availableStepIndexes(steps)).toEqual([0, 1, 2])
  })

  // The whole point of the bound: going back is history, forward is skipping work
  it('never offers a step beyond the one the user is on', () => {
    const steps = [step('a', 'complete'), step('b', 'current'), step('c'), step('d', 'complete')]
    expect(availableStepIndexes(steps)).toEqual([0, 1])
  })

  it('counts a pending step as the one the user is on', () => {
    expect(availableStepIndexes([step('a', 'complete'), step('b', 'pending')])).toEqual([0, 1])
  })

  it('offers everything once the whole wizard is complete', () => {
    expect(availableStepIndexes([step('a', 'complete'), step('b', 'complete')])).toEqual([0, 1])
  })

  it('offers nothing before any step is opened', () => {
    expect(availableStepIndexes([step('a'), step('b')])).toEqual([])
  })

  it('offers only the current step when nothing is finished yet', () => {
    expect(availableStepIndexes([step('a', 'current'), step('b')])).toEqual([0])
  })

  it('handles an empty wizard', () => {
    expect(availableStepIndexes([])).toEqual([])
  })
})

describe('isStepBackTarget', () => {
  const steps = [step('a', 'complete'), step('b', 'current'), step('c')]

  it('is a go-back only for a finished step', () => {
    expect(isStepBackTarget(steps, 0)).toBe(true)
  })

  it('is not a go-back for the step the user is already on', () => {
    expect(isStepBackTarget(steps, 1)).toBe(false)
  })

  it('is not a go-back for a step that was never reached', () => {
    expect(isStepBackTarget(steps, 2)).toBe(false)
  })

  it('tolerates an index that is not there', () => {
    expect(isStepBackTarget(steps, 9)).toBe(false)
    expect(isStepBackTarget([], 0)).toBe(false)
  })
})

describe('hasCompleteStep', () => {
  it('sees somewhere to go back to', () => {
    expect(hasCompleteStep([step('a', 'complete'), step('b', 'current')])).toBe(true)
  })

  it('sees nowhere to go back to on the first step', () => {
    expect(hasCompleteStep([step('a', 'current'), step('b')])).toBe(false)
    expect(hasCompleteStep([])).toBe(false)
  })
})

describe('nextStepIndex', () => {
  const steps = [step('a', 'complete'), step('b', 'complete'), step('c', 'current'), step('d')]

  it('walks one step at a time', () => {
    expect(nextStepIndex(steps, 1, 'previous')).toBe(0)
    expect(nextStepIndex(steps, 1, 'next')).toBe(2)
  })

  it('stops at the step the user is on rather than skipping forward', () => {
    expect(nextStepIndex(steps, 2, 'next', false)).toBe(2)
  })

  it('wraps around the available steps by default', () => {
    expect(nextStepIndex(steps, 2, 'next')).toBe(0)
    expect(nextStepIndex(steps, 0, 'previous')).toBe(2)
  })

  it('stops at both ends when wrapping is off', () => {
    expect(nextStepIndex(steps, 0, 'previous', false)).toBe(0)
  })

  it('passes over a step that was never reached', () => {
    const gapped = [step('a', 'complete'), step('b'), step('c', 'complete'), step('d', 'current')]
    expect(nextStepIndex(gapped, 0, 'next')).toBe(2)
    expect(nextStepIndex(gapped, 2, 'previous')).toBe(0)
  })

  it('restarts from the near end when the selection is no longer available', () => {
    expect(nextStepIndex(steps, 3, 'next')).toBe(0)
    expect(nextStepIndex(steps, 3, 'previous')).toBe(2)
  })

  it('leaves the selection alone for an intent that does not move it', () => {
    expect(nextStepIndex(steps, 1, 'confirm')).toBe(1)
    expect(nextStepIndex(steps, 1, 'cancel')).toBe(1)
  })

  it('has nowhere to go in a wizard that has not been started', () => {
    expect(nextStepIndex([step('a'), step('b')], -1, 'next')).toBe(-1)
    expect(nextStepIndex([], -1, 'next')).toBe(-1)
  })

  it('stays put when the current step is the only one available', () => {
    const only = [step('a', 'current'), step('b')]
    expect(nextStepIndex(only, 0, 'next')).toBe(0)
    expect(nextStepIndex(only, 0, 'previous')).toBe(0)
  })
})

describe('isGlobalCaptureKey', () => {
  it('takes only the three keys that drive a selection', () => {
    expect(isGlobalCaptureKey('ArrowUp')).toBe(true)
    expect(isGlobalCaptureKey('ArrowDown')).toBe(true)
    expect(isGlobalCaptureKey('Enter')).toBe(true)
  })

  // Taking these page-wide would swallow scrolling from wherever the user is
  it('leaves the scrolling keys to the page', () => {
    expect(isGlobalCaptureKey(' ')).toBe(false)
    expect(isGlobalCaptureKey('Home')).toBe(false)
    expect(isGlobalCaptureKey('End')).toBe(false)
    expect(isGlobalCaptureKey('PageDown')).toBe(false)
  })

  it('leaves everything else alone', () => {
    expect(isGlobalCaptureKey('ArrowLeft')).toBe(false)
    expect(isGlobalCaptureKey('Tab')).toBe(false)
    expect(isGlobalCaptureKey('Escape')).toBe(false)
    expect(isGlobalCaptureKey('a')).toBe(false)
  })

  it('takes nothing but ArrowLeft on the way into the step list', () => {
    expect(isGlobalCaptureKey('ArrowLeft', STEP_ENTRY_CAPTURE_KEYS)).toBe(true)
    expect(isGlobalCaptureKey('ArrowUp', STEP_ENTRY_CAPTURE_KEYS)).toBe(false)
    expect(isGlobalCaptureKey('Escape', STEP_ENTRY_CAPTURE_KEYS)).toBe(false)
  })

  it('takes the keys that drive and close the step list once it is open', () => {
    expect(isGlobalCaptureKey('ArrowUp', STEP_CAPTURE_KEYS)).toBe(true)
    expect(isGlobalCaptureKey('ArrowDown', STEP_CAPTURE_KEYS)).toBe(true)
    expect(isGlobalCaptureKey('Enter', STEP_CAPTURE_KEYS)).toBe(true)
    expect(isGlobalCaptureKey('ArrowRight', STEP_CAPTURE_KEYS)).toBe(true)
    expect(isGlobalCaptureKey('Escape', STEP_CAPTURE_KEYS)).toBe(true)
  })

  // Escape page-wide belongs to whatever the user has open, not to a wizard
  // that has nothing open to close
  it('leaves Escape alone unless the step list is what would close', () => {
    expect(isGlobalCaptureKey('Escape')).toBe(false)
    expect(isGlobalCaptureKey('Escape', STEP_ENTRY_CAPTURE_KEYS)).toBe(false)
  })

  it('still leaves the scrolling keys to the page in the step list', () => {
    expect(isGlobalCaptureKey(' ', STEP_CAPTURE_KEYS)).toBe(false)
    expect(isGlobalCaptureKey('Home', STEP_CAPTURE_KEYS)).toBe(false)
    expect(isGlobalCaptureKey('End', STEP_CAPTURE_KEYS)).toBe(false)
  })
})

describe('isEditableTarget', () => {
  const mount = (html: string) => {
    document.body.innerHTML = html
    return document.body.firstElementChild as Element
  }

  it('recognises the form fields a user types into', () => {
    expect(isEditableTarget(mount('<input type="text" />'))).toBe(true)
    expect(isEditableTarget(mount('<textarea></textarea>'))).toBe(true)
    expect(isEditableTarget(mount('<select><option>a</option></select>'))).toBe(true)
  })

  it('recognises a checkbox, which is still the page\'s key to handle', () => {
    expect(isEditableTarget(mount('<input type="checkbox" />'))).toBe(true)
  })

  it('recognises an editable region', () => {
    expect(isEditableTarget(mount('<div contenteditable="true"></div>'))).toBe(true)
    expect(isEditableTarget(mount('<div contenteditable></div>'))).toBe(true)
  })

  it('looks past the exact target to its ancestors', () => {
    const root = mount('<div contenteditable="true"><p><span id="deep">text</span></p></div>')
    expect(isEditableTarget(root.querySelector('#deep'))).toBe(true)
  })

  it('does not count a region that switched editing off', () => {
    expect(isEditableTarget(mount('<div contenteditable="false"></div>'))).toBe(false)
    const root = mount('<div contenteditable="false"><span id="deep">text</span></div>')
    expect(isEditableTarget(root.querySelector('#deep'))).toBe(false)
  })

  it('does not count ordinary controls or text', () => {
    expect(isEditableTarget(mount('<button type="button">Go</button>'))).toBe(false)
    expect(isEditableTarget(mount('<div><span id="deep">text</span></div>'))).toBe(false)
    expect(isEditableTarget(document.body)).toBe(false)
  })

  it('tolerates a target that is not an element', () => {
    expect(isEditableTarget(null)).toBe(false)
    expect(isEditableTarget(document)).toBe(false)
    expect(isEditableTarget(window)).toBe(false)
  })
})

describe('shouldCaptureGlobalKey', () => {
  const event = (over: Partial<Parameters<typeof shouldCaptureGlobalKey>[0]> = {}) => ({
    key: 'ArrowDown',
    defaultPrevented: false,
    metaKey: false,
    ctrlKey: false,
    altKey: false,
    target: document.body,
    ...over,
  })

  it('takes a bare arrow or Enter from anywhere on the page', () => {
    expect(shouldCaptureGlobalKey(event())).toBe(true)
    expect(shouldCaptureGlobalKey(event({ key: 'ArrowUp' }))).toBe(true)
    expect(shouldCaptureGlobalKey(event({ key: 'Enter' }))).toBe(true)
  })

  it('ignores keys it does not own', () => {
    expect(shouldCaptureGlobalKey(event({ key: ' ' }))).toBe(false)
    expect(shouldCaptureGlobalKey(event({ key: 'End' }))).toBe(false)
  })

  it('leaves a keystroke someone else already claimed', () => {
    expect(shouldCaptureGlobalKey(event({ defaultPrevented: true }))).toBe(false)
  })

  it('leaves shortcuts to the app', () => {
    expect(shouldCaptureGlobalKey(event({ metaKey: true }))).toBe(false)
    expect(shouldCaptureGlobalKey(event({ ctrlKey: true }))).toBe(false)
    expect(shouldCaptureGlobalKey(event({ altKey: true }))).toBe(false)
  })

  it('never takes a key out of something being typed into', () => {
    document.body.innerHTML = '<input type="text" id="field" /><textarea id="area"></textarea>'
    expect(shouldCaptureGlobalKey(event({ target: document.querySelector('#field') }))).toBe(false)
    expect(shouldCaptureGlobalKey(event({ key: 'Enter', target: document.querySelector('#area') }))).toBe(false)
  })

  // Shift is not a shortcut modifier here: shift+Enter is still an Enter
  it('still acts with shift held', () => {
    expect(shouldCaptureGlobalKey(event({ key: 'Enter', shiftKey: true } as never))).toBe(true)
  })

  it('applies every one of its filters to the step list keys too', () => {
    document.body.innerHTML = '<input type="text" id="field" />'
    const left = { key: STEP_MODE_KEY }
    expect(shouldCaptureGlobalKey(event(left), STEP_ENTRY_CAPTURE_KEYS)).toBe(true)
    expect(shouldCaptureGlobalKey(event({ ...left, defaultPrevented: true }), STEP_ENTRY_CAPTURE_KEYS)).toBe(false)
    expect(shouldCaptureGlobalKey(event({ ...left, metaKey: true }), STEP_ENTRY_CAPTURE_KEYS)).toBe(false)
    expect(shouldCaptureGlobalKey(event({ ...left, target: document.querySelector('#field') }), STEP_ENTRY_CAPTURE_KEYS)).toBe(false)
  })

  // ArrowLeft is a caret key, so this is the filter that matters most for it
  it('never takes an arrow out of a field the user is typing in', () => {
    document.body.innerHTML = '<input type="text" id="field" />'
    const target = document.querySelector('#field')
    expect(shouldCaptureGlobalKey(event({ key: 'ArrowLeft', target }), STEP_ENTRY_CAPTURE_KEYS)).toBe(false)
    expect(shouldCaptureGlobalKey(event({ key: 'ArrowRight', target }), STEP_CAPTURE_KEYS)).toBe(false)
    expect(shouldCaptureGlobalKey(event({ key: 'Escape', target }), STEP_CAPTURE_KEYS)).toBe(false)
  })
})

describe('stepToward', () => {
  it('advances one row per tick', () => {
    expect(stepToward(1, 4)).toBe(2)
    expect(stepToward(2, 4)).toBe(3)
    expect(stepToward(3, 4)).toBe(4)
  })

  it('retreats one row per tick', () => {
    expect(stepToward(4, 1)).toBe(3)
  })

  it('rests once it has arrived', () => {
    expect(stepToward(2, 2)).toBe(2)
  })

  it('never overshoots', () => {
    expect(stepToward(0, 1)).toBe(1)
    expect(stepToward(1, 0)).toBe(0)
  })
})
