import { useSelector } from 'react-redux'
import { v4 as uuid } from 'uuid'

import {
  allShortcutActions,
  asShortcutSets,
  DEFAULT_SHORTCUT_SET,
  defaultShortcuts,
  resolveShortcutBindings,
  shortcutConflicts,
} from '@cardinalapps/app-settings/src/shortcuts'
import type { ShortcutBinding, ShortcutSet } from '@cardinalapps/app-settings/src/shortcuts'
import type { SupportedLang } from '@cardinalapps/app-settings/src/types'

import { useAppDispatch } from '../../../../hooks/useAppDispatch'
import { settingsActions, settingsSelectors } from '../../../../store/slices/settings'
import set from '../../../../store/slices/settings/thunks/set'
import type { CardinalApp } from '../../../../lib/env/cardinal'

import i18n from '../i18n'

export const SET_NAME_MAX_LENGTH = 24

type KeyboardShortcutsSettings = {
  lang: SupportedLang,
  shortcut_set: string,
  custom_shortcut_sets: unknown,
  single_key_shortcuts?: boolean,
}

/**
 * The account's shortcut sets and every change the shortcuts editor makes to them, saved at once.
 *
 * Sets work the way saved themes do. The built-in `Default` set is immutable, so the first edit
 * to it forks a copy and selects that - which is what makes the shipped shortcuts something the
 * user can always come back to, however much they have deleted.
 */
const useShortcutSets = (app: CardinalApp) => {
  const dispatch = useAppDispatch()
  const settings = useSelector(settingsSelectors.current) as unknown as KeyboardShortcutsSettings
  const { lang, shortcut_set: selectedSet, single_key_shortcuts: singleKeyMode } = settings

  const customSets = asShortcutSets(settings.custom_shortcut_sets)
  const selectedCustomSet = customSets.find((customSet) => `custom:${customSet.id}` === selectedSet)
  const bindings = resolveShortcutBindings(selectedSet, customSets)
  const conflicts = shortcutConflicts(bindings, !!singleKeyMode)
  const actions = allShortcutActions(lang)

  // Applied locally first so the page reacts to the edit without waiting for the round trip
  const saveSettings = (patch: Record<string, unknown>) => {
    Object.entries(patch).forEach(([key, value]) => dispatch(settingsActions.set({ key, value })))
    dispatch(set({ settings: patch, app }))
  }

  // The lowest "Custom Shortcuts N" name not yet taken by an existing set
  const nextCustomSetName = (): string => {
    const pattern = /^Custom Shortcuts (\d+)$/
    const highest = customSets.reduce((max, customSet) => {
      const match = customSet.name.match(pattern)
      return match ? Math.max(max, parseInt(match[1], 10)) : max
    }, 0)
    return i18n['settings.shortcuts.custom-set-name'][lang].replace('{n}', String(highest + 1))
  }

  const addAndSelectSet = (newSet: ShortcutSet) => {
    saveSettings({
      custom_shortcut_sets: [...customSets, newSet],
      shortcut_set: `custom:${newSet.id}`,
    })
  }

  /**
   * Write the given bindings to the selected set. The built-in set cannot be written to, so an
   * edit to it forks a copy carrying the change and selects that instead.
   */
  const saveBindings = (next: ShortcutBinding[]) => {
    if (selectedCustomSet) {
      saveSettings({
        custom_shortcut_sets: customSets.map((customSet) => (
          customSet.id === selectedCustomSet.id ? { ...customSet, bindings: next } : customSet
        )),
      })
      return
    }

    addAndSelectSet({ id: uuid(), name: nextCustomSetName(), bindings: next })
  }

  const selectSet = (value: string) => saveSettings({ shortcut_set: value })

  const setSingleKeyMode = (value: boolean) => saveSettings({ single_key_shortcuts: value })

  const duplicate = () => {
    addAndSelectSet({ id: uuid(), name: nextCustomSetName(), bindings })
  }

  const reset = () => {
    saveBindings(defaultShortcuts)
  }

  // Trimmed and cut to length; a name of nothing leaves the set as it was
  const rename = (draft: string | null) => {
    const name = draft?.trim().slice(0, SET_NAME_MAX_LENGTH)

    if (name && selectedCustomSet) {
      saveSettings({
        custom_shortcut_sets: customSets.map((customSet) => (
          customSet.id === selectedCustomSet.id ? { ...customSet, name } : customSet
        )),
      })
    }
  }

  // Deletes the selected set and goes back to the built-in one
  const remove = () => {
    if (!selectedCustomSet) {
      return
    }

    saveSettings({
      shortcut_set: DEFAULT_SHORTCUT_SET,
      custom_shortcut_sets: customSets.filter((customSet) => customSet.id !== selectedCustomSet.id),
    })
  }

  // The sets to choose between, value to name: the built-in set, then the account's own
  const setOptions: Record<string, string> = {
    [DEFAULT_SHORTCUT_SET]: i18n['settings.shortcuts.set-default'][lang],
    ...Object.fromEntries(customSets.map((customSet) => [`custom:${customSet.id}`, customSet.name])),
  }

  return {
    lang,
    selectedSet,
    singleKeyMode: !!singleKeyMode,
    customSets,
    selectedCustomSet,
    bindings,
    conflicts,
    actions,
    setOptions,
    saveBindings,
    selectSet,
    setSingleKeyMode,
    duplicate,
    reset,
    rename,
    remove,
  }
}

export default useShortcutSets
