import { useState } from 'react'
import { Button } from '@cardinalapps/branding/button'
import { Icon, PlusIcon, WarningIcon, XIcon } from '@cardinalapps/branding/icon'
import { Select } from '@cardinalapps/branding/select'
import { resolveShortcutKeys } from '@cardinalapps/app-settings/src/shortcuts'
import { SettingsSection } from '@cardinalapps/ui/forms/SettingRow'
import { Switch } from '@cardinalapps/ui/forms/Switch'
import { focusRing } from '@cardinalapps/ui/shell/Layout'
import useShortcutRecorder from '@cardinalapps/ui/src/components/features/SettingsPanel/KeyboardShortcuts/useShortcutRecorder'
import useShortcutSets, { SET_NAME_MAX_LENGTH } from '@cardinalapps/ui/src/components/features/SettingsPanel/KeyboardShortcuts/useShortcutSets'
import { useStrings } from '@cardinalapps/ui/src/hooks/useStrings'
import { CardinalApp } from '@cardinalapps/ui/src/lib/env/cardinal'
import { shortcutKeycaps } from '@cardinalapps/ui/src/lib/shortcuts/keycaps'

import strings from './i18n'
import { ConfirmDelete, iconButton, MoreMenu, onRowReveal, RenameDialog } from './parts'

// A shortcut drawn as the keys it is pressed on, named the way this platform labels them.
const Keys = ({ keys }: { keys: string }) => (
  <span className="flex flex-wrap items-center gap-[0.25rem]">
    {shortcutKeycaps(keys).map((cap, index) => (
      <kbd
        key={`${cap.token}-${index}`}
        className="inline-flex min-w-[1.5rem] items-center justify-center bg-surface-hover px-[0.375rem] font-text type-body-s text-text-body"
      >
        {cap.label}
      </kbd>
    ))}
  </span>
)

/*
  The keyboard shortcuts: one row per binding, the keys that fire it and the action it runs. A row's
  keys are recorded by pressing its keys button and then the combination; Esc or clicking away
  leaves it as it was. The Default set can't change, so the first edit to it saves a copy as the
  account's own and switches to that.
*/
const ShortcutsTab = () => {
  const t = useStrings(strings)
  const sets = useShortcutSets(CardinalApp.MUSIC)
  const { selectedSet, singleKeyMode, selectedCustomSet, bindings, conflicts, actions, setOptions } = sets
  const recorder = useShortcutRecorder({ bindings, actions, saveBindings: sets.saveBindings })
  const [renaming, setRenaming] = useState<string | null>(null)
  const [deleting, setDeleting] = useState(false)
  const actionOptions = actions.map((action) => ({ value: action.id, label: action.label }))
  const actionName = (id: string) => actions.find((action) => action.id === id)?.label ?? id

  return (
    <>
      <SettingsSection>
        <Switch
          label={t('settings.shortcuts.single-key')}
          help={t('settings.shortcuts.single-key.help')}
          checked={singleKeyMode}
          onCheckedChange={sets.setSingleKeyMode}
          data-testid="setting-single_key_shortcuts"
        />
        <div className="flex items-end gap-xs">
          <Select
            label={t('settings.shortcuts.set')}
            value={selectedSet in setOptions ? selectedSet : 'default'}
            options={Object.entries(setOptions).map(([value, label]) => ({ value, label }))}
            onValueChange={(value) => { if (value) sets.selectSet(value) }}
            className="min-w-0 flex-1 sm:max-w-[20rem]"
            data-testid="setting-shortcut_set"
          />
          <MoreMenu
            label={t('settings.shortcuts.more')}
            testId="shortcut-set-actions"
            actions={[
              { id: 'rename', label: t('settings.shortcuts.rename'), disabled: !selectedCustomSet, onSelect: () => setRenaming(selectedCustomSet?.name ?? '') },
              { id: 'duplicate', label: t('settings.shortcuts.duplicate'), onSelect: sets.duplicate },
              { id: 'reset', label: t('settings.shortcuts.reset'), disabled: !selectedCustomSet, onSelect: sets.reset },
              { id: 'delete', label: t('settings.shortcuts.delete'), disabled: !selectedCustomSet, onSelect: () => setDeleting(true) },
            ]}
          />
        </div>
      </SettingsSection>

      <ul className="m-0 mt-l flex list-none flex-col gap-s p-0 md:gap-2xs" data-testid="shortcut-rows">
        {recorder.rows.map((binding, index) => {
          const recording = recorder.recordingIndex === index
          const keys = resolveShortcutKeys(binding.keys, singleKeyMode)
          const conflicted = !!binding.keys && conflicts.has(keys)
          const action = actionName(binding.action)

          return (
            <li key={index} className="group/row grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-xs md:grid-cols-[10rem_minmax(0,1fr)_auto]" data-testid={`shortcut-row-${index}`}>
              <button
                type="button"
                ref={recording ? recorder.recordingButton : undefined}
                aria-label={t('settings.shortcuts.keys', { action })}
                aria-describedby={conflicted ? `shortcut-conflict-${index}` : undefined}
                aria-pressed={recording}
                onClick={() => (recording ? recorder.stopRecording() : recorder.startRecording(index))}
                onBlur={() => recording && recorder.stopRecording()}
                data-testid={`shortcut-keys-${index}`}
                data-recording={recording || undefined}
                className={`col-start-1 row-start-2 flex min-h-[2.75rem] w-fit min-w-[6rem] cursor-pointer md:row-start-1 md:w-full items-center gap-2xs border-solid border-(length:--cb-rule-row) bg-transparent px-xs text-start ${recording ? 'border-text bg-surface-hover' : 'border-transparent hover:bg-surface-hover'} ${focusRing}`}
              >
                {recording
                  ? <span className="type-body-s text-text-soft">{t('settings.shortcuts.press-keys')}</span>
                  : <Keys keys={keys} />}
                {conflicted && <Icon icon={WarningIcon} className="ms-auto text-status-warning" />}
              </button>
              <Select
                label={t('settings.shortcuts.action')}
                value={binding.action}
                options={actionOptions}
                onValueChange={(value) => recorder.changeAction(index, value || binding.action)}
                className="col-start-1 row-start-1 min-w-0 md:col-start-2 [&_[data-slot=select-label]]:sr-only [&_[data-slot=select-trigger]]:border-transparent [&_[data-slot=select-trigger]]:bg-transparent [&_[data-slot=select-trigger]:hover]:bg-surface-hover [&_[data-slot=select-trigger][data-popup-open]]:border-rule"
              />
              <button
                type="button"
                className={`col-start-2 row-start-1 md:col-start-3 ${iconButton} ${onRowReveal}`}
                aria-label={t('settings.shortcuts.remove', { action })}
                onClick={() => recorder.removeShortcut(index)}
                data-testid={`shortcut-remove-${index}`}
              >
                <Icon icon={XIcon} />
              </button>
              {conflicted && (
                <p id={`shortcut-conflict-${index}`} className="col-span-full m-0 ps-xs type-body-s text-text-soft">{t('settings.shortcuts.conflict')}</p>
              )}
            </li>
          )
        })}
      </ul>

      <Button
        intent="ghost"
        className="mt-s -ms-xs"
        onClick={recorder.addShortcut}
        disabled={!!recorder.draftAction}
        data-testid="shortcut-add"
      >
        <Icon icon={PlusIcon} />
        {t('settings.shortcuts.add')}
      </Button>

      <RenameDialog
        title={t('settings.shortcuts.rename.title')}
        name={renaming}
        maxLength={SET_NAME_MAX_LENGTH}
        onSave={(next) => {
          sets.rename(next)
          setRenaming(null)
        }}
        onClose={() => setRenaming(null)}
        testId="shortcut-set-rename"
      />
      <ConfirmDelete
        open={deleting && !!selectedCustomSet}
        title={t('settings.shortcuts.delete.title', { name: selectedCustomSet?.name ?? '' })}
        message={t('settings.shortcuts.delete.message')}
        onConfirm={sets.remove}
        onClose={() => setDeleting(false)}
        testId="shortcut-set-delete"
      />
    </>
  )
}

export default ShortcutsTab
