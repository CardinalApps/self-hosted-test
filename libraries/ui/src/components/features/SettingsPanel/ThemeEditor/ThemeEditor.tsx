import { useEffect, useRef, useState } from 'react'
import clsx from 'clsx'

import { COLORS as ACCENT_COLOR_PRESETS } from '@cardinalapps/app-settings/src/common/accent_color'
import { exposedThemeTokens, themeTokens } from '@cardinalapps/app-settings/src/themeTokens'
import type { ThemeToken } from '@cardinalapps/app-settings/src/themeTokens'

import ColorInput from '../../../forms/ColorInput'
import RangeInput from '../../../forms/RangeInput'
import Select from '../../../forms/Select'
import TextInput from '../../../forms/TextInput'
import Button from '../../../interaction/Button'
import Confirm from '../../../interaction/Confirm'
import Card from '../../../layout/Card'
import Modal from '../../../layout/Modal'
import H3 from '../../../typography/H3'

import { CardinalApp } from '../../../../lib/env/cardinal'

import i18n from '../i18n'
import useCustomThemes, { ACCENT_COLOR_DEFAULT, ACCENT_COLOR_VAR, THEME_NAME_MAX_LENGTH } from './useCustomThemes'
import useThemeOptions from './useThemeOptions'
import { fontOptions } from './fontOptions'

import './ThemeEditor.css'

// The exposed tokens grouped into sections, in manifest order
const tokenGroups: { name: string, tokens: ThemeToken[] }[] = []
exposedThemeTokens.forEach((token) => {
  const group = tokenGroups.find((candidate) => candidate.name === token.group)
  if (group) {
    group.tokens.push(token)
  } else {
    tokenGroups.push({ name: token.group, tokens: [token] })
  }
})

/**
 * The bespoke theme editor: every exposed theme token as a live input, grouped into titled cards.
 * Built-in themes are immutable - the first edit forks the active theme into a new custom theme
 * and selects it. Edits to a custom theme write into it directly; there is no save step.
 */
const ThemeEditor = ({ app }: { app: CardinalApp }) => {
  const {
    lang,
    theme,
    accentColor,
    selectedCustomTheme,
    themeVars,
    isOverridden: isVarOverridden,
    selectTheme,
    setOverride,
    clearOverride,
    duplicate,
    reset,
    rename,
    copy,
    paste,
    remove,
  } = useCustomThemes(app)
  const themeOptions = useThemeOptions()

  const probeRef = useRef<HTMLDivElement>(null)
  const [appliedBaseTheme, setAppliedBaseTheme] = useState('light')
  const [baseValues, setBaseValues] = useState<Record<string, string>>({})
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const [renameDraft, setRenameDraft] = useState<string | null>(null)

  /**
   * Track which built-in theme the surrounding app actually has applied. Read from the DOM rather
   * than the theme setting so the editor stays truthful in hosts where the two can diverge (eg. the
   * Storybook preview, where the toolbar drives data-theme).
   */
  useEffect(() => {
    const host = probeRef.current?.parentElement?.closest('[data-theme]')
    const domTheme = host?.getAttribute('data-theme')
    if (domTheme && domTheme !== appliedBaseTheme) {
      setAppliedBaseTheme(domTheme)
    }
  })

  /**
   * Read every token's un-overridden value from the probe element. The probe
   * carries its own data-theme attribute, so the theme CSS matches it directly
   * and beats any inline overrides inherited from the app root.
   */
  useEffect(() => {
    if (!probeRef.current) {
      return
    }

    const computed = getComputedStyle(probeRef.current)
    const values: Record<string, string> = {}
    themeTokens.forEach((token) => {
      values[token.varName] = computed.getPropertyValue(token.varName).trim()
    })
    setBaseValues(values)
  }, [appliedBaseTheme])

  // The value a token's input should show right now
  const currentValue = (token: ThemeToken): string => {
    if (token.varName === ACCENT_COLOR_VAR) {
      return accentColor || ACCENT_COLOR_DEFAULT
    }

    return themeVars[token.varName]
      ?? baseValues[token.varName]
      ?? ''
  }

  const isOverridden = (token: ThemeToken): boolean => isVarOverridden(token.varName)

  const handleThemeChange = (value: string) => {
    selectTheme(value)
  }

  const handleDuplicate = () => {
    duplicate()
  }

  const handleResetTheme = () => {
    reset()
  }

  const handleRenameSave = () => {
    rename(renameDraft)
    setRenameDraft(null)
  }

  const handleCopy = () => copy()

  const handlePaste = () => paste()

  const handleDeleteClose = (confirmed: boolean) => {
    setConfirmingDelete(false)

    if (!confirmed || !selectedCustomTheme) {
      return
    }

    remove()
  }

  // The accent color is the one token that offers the app's preset palette alongside a custom color
  const presetsFor = (token: ThemeToken) => (
    token.varName === ACCENT_COLOR_VAR ? ACCENT_COLOR_PRESETS : undefined
  )

  // Pick the right input for the token
  const renderInput = (token: ThemeToken) => {
    if (token.type === 'font') {
      return (
        <Select
          name={token.varName}
          options={fontOptions(lang)}
          value={currentValue(token)}
          min={1}
          multi={false}
          size="s"
          onChange={(value) => setOverride(token.varName, value)}
        />
      )
    }

    if (token.type === 'length') {
      return (
        <RangeInput
          name={token.varName}
          value={Math.round(parseFloat(currentValue(token)) || 0)}
          min={token.min}
          max={token.max}
          unit="px"
          onChange={(value) => setOverride(token.varName, `${value}px`)}
        />
      )
    }

    return (
      <ColorInput
        name={token.varName}
        value={currentValue(token)}
        alpha={token.alphaAllowed}
        presets={presetsFor(token)}
        size="s"
        onChange={(value) => setOverride(token.varName, value)}
      />
    )
  }

  return (
    <div className="theme-editor">
      <div ref={probeRef} className="theme-editor-probe" data-theme={appliedBaseTheme} aria-hidden="true" />
      <div className="theme-editor-header">
        <Select
          name="theme"
          size="s"
          layout="underline"
          multi={false}
          min={1}
          value={theme}
          options={themeOptions}
          onChange={handleThemeChange}
        />
        <div className="theme-actions">
          <Button
            solid
            disabled={!selectedCustomTheme}
            data-testid="theme-rename"
            onClick={() => setRenameDraft(selectedCustomTheme.name)}
          >
            {i18n['settings.theme-editor.rename'][lang]}
          </Button>
          <Button solid disabled={!selectedCustomTheme} onClick={handleCopy}>
            {i18n['settings.theme-editor.copy'][lang]}
          </Button>
          <Button solid onClick={handlePaste}>
            {i18n['settings.theme-editor.paste'][lang]}
          </Button>
          <Button
            solid
            disabled={!selectedCustomTheme || !Object.keys(themeVars).length}
            onClick={handleResetTheme}
          >
            {i18n['settings.theme-editor.reset-theme'][lang]}
          </Button>
          <Button solid data-testid="theme-duplicate" onClick={handleDuplicate}>
            {i18n['settings.theme-editor.duplicate'][lang]}
          </Button>
          <Button solid disabled={!selectedCustomTheme} onClick={() => setConfirmingDelete(true)}>
            {i18n['settings.theme-editor.delete'][lang]}
          </Button>
        </div>
      </div>
      {confirmingDelete && selectedCustomTheme && (
        <Confirm
          title={i18n['settings.theme-editor.delete-title'][lang]}
          message={i18n['settings.theme-editor.delete-message'][lang].replace('{name}', selectedCustomTheme.name)}
          confirmButtonIsDangerous
          onClose={handleDeleteClose}
        />
      )}
      {renameDraft !== null && selectedCustomTheme && (
        <Modal
          width={420}
          onClose={() => setRenameDraft(null)}
          header={<H3>{i18n['settings.theme-editor.rename-title'][lang]}</H3>}
          footer={(
            <>
              <Button textual onClick={() => setRenameDraft(null)}>
                {i18n['settings.theme-editor.rename-cancel'][lang]}
              </Button>
              <Button textual data-testid="theme-rename-save" disabled={!renameDraft.trim()} onClick={handleRenameSave}>
                {i18n['settings.theme-editor.rename-save'][lang]}
              </Button>
            </>
          )}
        >
          <div className="theme-rename">
            <TextInput
              data-testid="theme-rename-input"
              value={renameDraft}
              maxLength={THEME_NAME_MAX_LENGTH}
              onChange={setRenameDraft}
              onEnter={handleRenameSave}
            />
          </div>
        </Modal>
      )}
      {tokenGroups.map((group) => (
        <Card
          className="theme-editor-group"
          key={group.name}
          padding="thin"
          bg={2}
          border={3}
          header={<H3>{group.name}</H3>}
        >
          {group.tokens.map((token) => (
            <div className="theme-editor-row" key={token.varName}>
              <span className="row-label" title={token.varName}>{token.label}</span>
              <div className={clsx('row-controls', !!presetsFor(token) && 'stacked')}>
                {renderInput(token)}
                <Button
                  circleIcon
                  icon="fas fa-undo"
                  title={i18n['settings.theme-editor.reset'][lang]}
                  disabled={!isOverridden(token)}
                  onClick={() => clearOverride(token.varName)}
                />
              </div>
            </div>
          ))}
        </Card>
      ))}
    </div>
  )
}

export default ThemeEditor
