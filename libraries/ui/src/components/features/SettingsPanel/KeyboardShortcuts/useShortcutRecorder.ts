import { useEffect, useRef, useState } from 'react'
import { useRecordHotkeys } from 'react-hotkeys-hook'

import { isShortcutModifier } from '@cardinalapps/app-settings/src/shortcuts'
import type { ShortcutActionDefinition, ShortcutBinding } from '@cardinalapps/app-settings/src/shortcuts'

import { isApplePlatform } from '../../../../lib/shortcuts/keycaps'
import { recordedKeysToBinding } from '../../../../lib/shortcuts/record'

// Escape leaves recording rather than being recorded: it is what closes modals and drawers
// throughout the apps, and those are deliberately not shortcuts.
const UNRECORDABLE = ['escape']

type ShortcutRecorderOptions = {
  bindings: ShortcutBinding[],
  actions: ShortcutActionDefinition[],
  saveBindings: (next: ShortcutBinding[]) => void,
}

/**
 * Recording the keys for a row of the shortcuts editor, and adding, removing and re-pointing rows.
 * Put `recordingButton` on the keys button of the row that is listening.
 */
const useShortcutRecorder = ({ bindings, actions, saveBindings }: ShortcutRecorderOptions) => {
  /*
   * A shortcut being added has no keys yet, which is not something that can be stored - a binding
   * with nothing to press would never fire. So it is held here until its keys are recorded, and
   * abandoning the recording abandons the row.
   */
  const [draftAction, setDraftAction] = useState<string | null>(null)
  const rows = draftAction ? [...bindings, { keys: '', action: draftAction }] : bindings

  const [recordingIndex, setRecordingIndex] = useState<number | null>(null)
  const [recordedKeys, { start, stop, resetKeys }] = useRecordHotkeys(false, UNRECORDABLE)
  const recordingButton = useRef<HTMLButtonElement>(null)

  const stopRecording = () => {
    stop()
    resetKeys()
    setRecordingIndex(null)
    setDraftAction(null)
  }

  const startRecording = (index: number) => {
    resetKeys()
    setRecordingIndex(index)
    start()
  }

  /**
   * Commit a recording once a key of its own has been pressed. Modifiers alone keep the row
   * listening, which is what lets a combination be built up one key at a time.
   */
  useEffect(() => {
    if (recordingIndex === null) {
      return
    }

    const recorded = [...recordedKeys]

    if (!recorded.some((token) => !isShortcutModifier(token))) {
      return
    }

    const keys = recordedKeysToBinding(recorded, isApplePlatform())

    if (keys && draftAction) {
      saveBindings([...bindings, { keys, action: draftAction }])
    } else if (keys) {
      saveBindings(bindings.map((binding, index) => (index === recordingIndex ? { ...binding, keys } : binding)))
    }

    stopRecording()
  }, [recordedKeys, recordingIndex])

  /*
   * Hand focus to the row that is listening, including a row that was just added, whose button
   * the user never clicked. A recording that is not focused could not be called off by clicking
   * away, and would rebind the row on the next keypress anywhere in the app.
   */
  useEffect(() => {
    if (recordingIndex !== null) {
      recordingButton.current?.focus()
    }
  }, [recordingIndex])

  /**
   * Escape leaves the row as it was. Taken in the capture phase so the settings panel's own
   * Escape handler does not close the whole panel out from under the recording.
   */
  useEffect(() => {
    if (recordingIndex === null) {
      return
    }

    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        stopRecording()
      }
    }

    document.addEventListener('keydown', onEsc, true)
    return () => document.removeEventListener('keydown', onEsc, true)
  }, [recordingIndex])

  // A new row goes straight into recording, since it is the keys that decide whether it exists
  const addShortcut = () => {
    setDraftAction(actions[0]?.id)
    startRecording(bindings.length)
  }

  const removeShortcut = (index: number) => {
    stopRecording()

    if (index < bindings.length) {
      saveBindings(bindings.filter((binding, current) => current !== index))
    }
  }

  const changeAction = (index: number, action: string) => {
    if (index < bindings.length) {
      saveBindings(bindings.map((binding, current) => (current === index ? { ...binding, action } : binding)))
    } else {
      setDraftAction(action)
    }
  }

  return {
    rows,
    draftAction,
    recordingIndex,
    recordingButton,
    startRecording,
    stopRecording,
    addShortcut,
    removeShortcut,
    changeAction,
  }
}

export default useShortcutRecorder
