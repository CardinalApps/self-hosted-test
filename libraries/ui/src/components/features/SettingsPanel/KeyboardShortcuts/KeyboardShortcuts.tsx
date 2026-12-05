import { useState } from 'react'
import clsx from 'clsx'

import { resolveShortcutKeys } from '@cardinalapps/app-settings/src/shortcuts'

import Button from '../../../interaction/Button'
import Confirm from '../../../interaction/Confirm'
import Select from '../../../forms/Select'
import TextInput from '../../../forms/TextInput'
import ToggleSwitch from '../../../forms/ToggleSwitch'
import Icon from '../../../typography/Icon'
import H3 from '../../../typography/H3'
import Kbd from '../../../typography/Kbd'
import Modal from '../../../layout/Modal'

import { CardinalApp } from '../../../../lib/env/cardinal'

import i18n from '../i18n'
import useShortcutRecorder from './useShortcutRecorder'
import useShortcutSets, { SET_NAME_MAX_LENGTH } from './useShortcutSets'

import './KeyboardShortcuts.css'

/**
 * The keyboard shortcuts editor: one row per binding, each pairing the keys that fire it with
 * the action it runs.
 *
 * Sets work the way saved themes do. The built-in `Default` set is immutable, so the first edit
 * to it forks a copy and selects that - which is what makes the shipped shortcuts something the
 * user can always come back to, however much they have deleted.
 */
const KeyboardShortcuts = ({ app }: { app: CardinalApp }) => {
  const {
    lang,
    selectedSet,
    singleKeyMode,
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
  } = useShortcutSets(app)
  const {
    rows,
    draftAction,
    recordingIndex,
    recordingButton,
    startRecording,
    stopRecording,
    addShortcut,
    removeShortcut,
    changeAction,
  } = useShortcutRecorder({ bindings, actions, saveBindings })

  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const [renameDraft, setRenameDraft] = useState<string | null>(null)

  const t = (key: string) => i18n[key]?.[lang]

  const handleDuplicate = () => duplicate()

  const handleResetSet = () => reset()

  const handleRenameSave = () => {
    rename(renameDraft)
    setRenameDraft(null)
  }

  const handleDeleteClose = (confirmed: boolean) => {
    setConfirmingDelete(false)

    if (!confirmed || !selectedCustomSet) {
      return
    }

    remove()
  }

  const actionOptions = Object.fromEntries(actions.map((action) => [action.id, action.label]))

  return (
    <div className="keyboard-shortcuts">
      <ToggleSwitch
        value={!!singleKeyMode}
        onChange={(value) => setSingleKeyMode(value)}
        layout="box"
        title={t('settings.shortcuts.single-key-title')}
        description={t('settings.shortcuts.single-key-desc')}
      />

      <div className="shortcut-set-header">
        <Select
          name="shortcut_set"
          size="s"
          layout="underline"
          multi={false}
          min={1}
          value={selectedSet}
          options={setOptions}
          onChange={(value) => selectSet(value)}
        />
        <div className="shortcut-set-actions">
          <Button
            solid
            disabled={!selectedCustomSet}
            data-testid="shortcut-set-rename"
            onClick={() => setRenameDraft(selectedCustomSet.name)}
          >
            {t('settings.shortcuts.rename')}
          </Button>
          <Button solid data-testid="shortcut-set-duplicate" onClick={handleDuplicate}>
            {t('settings.shortcuts.duplicate')}
          </Button>
          <Button solid disabled={!selectedCustomSet} onClick={handleResetSet}>
            {t('settings.shortcuts.reset')}
          </Button>
          <Button solid disabled={!selectedCustomSet} onClick={() => setConfirmingDelete(true)}>
            {t('settings.shortcuts.delete')}
          </Button>
        </div>
      </div>

      <div className="shortcut-row heading">
        <div className="shortcut-keys">{t('settings.shortcuts.column-keys')}</div>
        <div className="shortcut-action">{t('settings.shortcuts.column-action')}</div>
        <div className="shortcut-controls" />
      </div>

      {rows.map((binding, index) => {
        const recording = recordingIndex === index
        const conflicted = conflicts.has(resolveShortcutKeys(binding.keys, !!singleKeyMode))

        return (
          <div key={index} className="shortcut-row">
            <div className="shortcut-keys">
              <button
                type="button"
                ref={recording ? recordingButton : undefined}
                className={clsx('keys-button', recording && 'recording', conflicted && 'conflicted')}
                title={conflicted ? t('settings.shortcuts.conflict') : undefined}
                onClick={() => (recording ? stopRecording() : startRecording(index))}
                onBlur={() => recording && stopRecording()}
              >
                {recording
                  ? <span className="recording-prompt">{t('settings.shortcuts.press-keys')}</span>
                  : <Kbd keys={resolveShortcutKeys(binding.keys, !!singleKeyMode)} size="s" />
                }
              </button>
              {!!conflicted && <Icon fa="fas fa-exclamation-triangle" title={t('settings.shortcuts.conflict')} />}
            </div>
            <div className="shortcut-action">
              <Select
                size="s"
                multi={false}
                min={1}
                value={binding.action}
                options={actionOptions}
                onChange={(selected) => changeAction(index, selected || binding.action)}
              />
            </div>
            <div className="shortcut-controls">
              <button
                type="button"
                className="remove"
                aria-label={t('settings.shortcuts.remove')}
                title={t('settings.shortcuts.remove')}
                onClick={() => removeShortcut(index)}
              >
                <Icon fa="fas fa-times" />
              </button>
            </div>
          </div>
        )
      })}

      <Button icon="fas fa-plus" onClick={addShortcut} disabled={!!draftAction}>
        {t('settings.shortcuts.add')}
      </Button>

      {confirmingDelete && selectedCustomSet && (
        <Confirm
          title={t('settings.shortcuts.delete-title')}
          message={t('settings.shortcuts.delete-message').replace('{name}', selectedCustomSet.name)}
          confirmButtonIsDangerous
          onClose={handleDeleteClose}
        />
      )}

      {renameDraft !== null && selectedCustomSet && (
        <Modal
          width={420}
          onClose={() => setRenameDraft(null)}
          header={<H3>{t('settings.shortcuts.rename-title')}</H3>}
          footer={(
            <>
              <Button textual onClick={() => setRenameDraft(null)}>
                {t('settings.shortcuts.rename-cancel')}
              </Button>
              <Button
                textual
                data-testid="shortcut-set-rename-save"
                disabled={!renameDraft.trim()}
                onClick={handleRenameSave}
              >
                {t('settings.shortcuts.rename-save')}
              </Button>
            </>
          )}
        >
          <div className="shortcut-set-rename">
            <TextInput
              data-testid="shortcut-set-rename-input"
              value={renameDraft}
              maxLength={SET_NAME_MAX_LENGTH}
              onChange={setRenameDraft}
              onEnter={handleRenameSave}
            />
          </div>
        </Modal>
      )}
    </div>
  )
}

export default KeyboardShortcuts
