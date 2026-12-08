import { useEffect, useLayoutEffect, useState } from 'react'
import { Collapsible } from '@base-ui/react/collapsible'
import { Icon, ArrowClockwiseIcon, CaretRightIcon, PlusIcon } from '@cardinalapps/branding/icon'
import { Select } from '@cardinalapps/branding/select'
import { COLORS as ACCENT_PRESETS } from '@cardinalapps/app-settings/src/common/accent_color'
import { ColorField } from '@cardinalapps/ui/forms/ColorField'
import { SettingRow, SettingsSection } from '@cardinalapps/ui/forms/SettingRow'
import { ConfirmDelete, iconButton, MoreMenu, onRowReveal, RenameDialog } from '@cardinalapps/ui/forms/SettingsTabs'
import { Slider } from '@cardinalapps/ui/forms/Slider'
import { Swatches } from '@cardinalapps/ui/forms/Swatches'
import { ArtworkColor, safeColor } from '@cardinalapps/ui/media/ArtworkColor'
import { useAppearance } from '@cardinalapps/ui/shell/Appearance'
import { focusRing } from '@cardinalapps/ui/shell/Layout'
import { DEFAULT_FONT_STACK, fontOptions } from '@cardinalapps/ui/src/components/features/SettingsPanel/ThemeEditor/fontOptions'
import useCustomThemes, { ACCENT_COLOR_DEFAULT, ACCENT_COLOR_VAR, THEME_NAME_MAX_LENGTH } from '@cardinalapps/ui/src/components/features/SettingsPanel/ThemeEditor/useCustomThemes'
import useThemeOptions from '@cardinalapps/ui/src/components/features/SettingsPanel/ThemeEditor/useThemeOptions'
import { useStrings } from '@cardinalapps/ui/src/hooks/useStrings'
import { CardinalApp } from '@cardinalapps/ui/src/lib/env/cardinal'

import strings from './i18n'

type TokenKind = 'color' | 'alpha' | 'length' | 'font'

type Token = { name: string, kind: TokenKind, role?: string, min?: number, max?: number }

/*
  The custom-theme variables the branded app draws, by group, each with the brand role whose
  starting value it shows (see `customTheme.ts` in the Appearance shell). The rest of a theme's
  variables are kept as they are, for the legacy app.
*/
const GROUPS: { id: string, tokens: Token[] }[] = [
  {
    id: 'backgrounds',
    tokens: [
      { name: '--bg-2', kind: 'color', role: 'ground' },
      { name: '--bg-1', kind: 'color', role: 'surface-raised' },
      { name: '--bg-3', kind: 'color', role: 'surface-hover' },
      { name: '--bg-5', kind: 'color', role: 'ground-low' },
    ],
  },
  {
    id: 'text',
    tokens: [
      { name: '--text-color-1', kind: 'color', role: 'text' },
      { name: '--text-color-2', kind: 'color', role: 'text-body' },
      { name: '--text-color-3', kind: 'color', role: 'text-soft' },
      { name: '--text-color-4', kind: 'color', role: 'disabled' },
    ],
  },
  {
    id: 'lines',
    tokens: [
      { name: '--border-color-1', kind: 'alpha', role: 'rule' },
      { name: '--border-color-focus', kind: 'color', role: 'focus' },
      { name: '--input-bg', kind: 'alpha', role: 'glass' },
      { name: '--scrollbar-color', kind: 'color', role: 'text-soft' },
    ],
  },
  {
    id: 'status',
    tokens: [
      { name: '--info', kind: 'color', role: 'status-info' },
      { name: '--success', kind: 'color', role: 'status-good' },
      { name: '--warning', kind: 'color', role: 'status-warning' },
      { name: '--danger', kind: 'color', role: 'status-bad' },
    ],
  },
  {
    id: 'glass',
    tokens: [
      { name: '--glass-bg', kind: 'alpha', role: 'ground' },
      { name: '--glass-blur', kind: 'length', min: 0, max: 60 },
    ],
  },
  {
    id: 'type',
    tokens: [
      { name: '--font-family', kind: 'font' },
    ],
  },
]

const ROLES = [...new Set(GROUPS.flatMap((group) => group.tokens.map((token) => token.role).filter(Boolean)))] as string[]

const hex = (n: number) => Math.round(n).toString(16).padStart(2, '0')

// A computed `rgb()`/`rgba()` as hex, with the alpha only when it isn't opaque.
const toHex = (computed: string) => {
  const match = /rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/.exec(computed)
  if (!match) {
    return ''
  }
  const alpha = match[4] === undefined ? 1 : Number(match[4])

  return `#${hex(+match[1])}${hex(+match[2])}${hex(+match[3])}${alpha < 1 ? hex(alpha * 255) : ''}`
}

/*
  What each role is in this mode before any custom theme, read from a hidden probe that carries
  the brand but is left out of the custom theme's stylesheet. The glass tint starts as the page at
  the opacity glass gives it.
*/
const useBaseValues = (mode: string) => {
  const [values, setValues] = useState<Record<string, string>>({})

  useLayoutEffect(() => {
    const probe = document.createElement('div')
    probe.hidden = true
    probe.setAttribute('data-theme', document.documentElement.getAttribute('data-theme') ?? '')
    probe.setAttribute('data-theme-probe', '')
    document.body.append(probe)
    const read: Record<string, string> = {}
    ROLES.forEach((role) => {
      const span = document.createElement('span')
      span.style.color = `var(--cb-color-${role})`
      probe.append(span)
      read[role] = toHex(getComputedStyle(span).color)
    })
    probe.remove()
    setValues(read)
  }, [mode])

  return values
}

const LengthSlider = ({ label, value, min, max, onCommit }: { label: string, value: number, min?: number, max?: number, onCommit: (value: number) => void }) => {
  const [draft, setDraft] = useState(value)

  useEffect(() => setDraft(value), [value])

  return (
    <span className="flex w-[12rem] items-center gap-xs">
      <Slider label={label} value={draft} min={min} max={max} tone="ink" valueText={(n) => `${n}px`} onValueChange={setDraft} onValueCommitted={onCommit} />
      <span aria-hidden className="w-[4ch] shrink-0 text-end type-body-s text-text-soft [font-variant-numeric:tabular-nums]">{draft}</span>
    </span>
  )
}

const TokenRow = ({ token, value, base, overridden, onSet, onReset }: {
  token: Token,
  value: string | undefined,
  base: string,
  overridden: boolean,
  onSet: (value: string) => void,
  onReset: () => void,
}) => {
  const t = useStrings(strings)
  const label = t.dynamic(`settings.theme.token.${token.name}`, token.name)
  const shown = value ?? base

  const reset = overridden
    ? (
      <button
        type="button"
        className={`${iconButton} ${onRowReveal}`}
        aria-label={t('settings.theme.reset-token', { name: label })}
        onClick={onReset}
        data-testid={`theme-token-reset${token.name}`}
      >
        <Icon icon={ArrowClockwiseIcon} />
      </button>
    )
    : <span aria-hidden className="size-[2.75rem] shrink-0" />

  return (
    <SettingRow label={label} className="group/row" data-testid={`theme-token${token.name}`}>
      {({ labelId }) => (
        <span className="flex items-center gap-2xs">
          {token.kind === 'font' && (
            <Select
              label={label}
              value={shown}
              options={Object.entries(fontOptions('en')).map(([stack, name]) => ({
                value: stack,
                label: stack === DEFAULT_FONT_STACK ? t('settings.theme.font.default') : name,
              }))}
              onValueChange={(next) => { if (next) onSet(next) }}
              className="w-[14rem] [&_[data-slot=select-label]]:sr-only"
            />
          )}
          {token.kind === 'length' && (
            <LengthSlider label={label} value={Math.round(parseFloat(shown) || 0)} min={token.min} max={token.max} onCommit={(n) => onSet(`${n}px`)} />
          )}
          {(token.kind === 'color' || token.kind === 'alpha') && (
            <ColorField value={shown} alpha={token.kind === 'alpha'} onCommit={onSet} aria-labelledby={labelId} data-testid={`theme-token-value${token.name}`} />
          )}
          {reset}
        </span>
      )}
    </SettingRow>
  )
}

type Themes = ReturnType<typeof useCustomThemes>

const Tokens = ({ themes }: { themes: Themes }) => {
  const t = useStrings(strings)
  const { mode } = useAppearance()
  const { themeVars, isOverridden, setOverride, clearOverride } = themes
  const base = useBaseValues(mode)

  const baseOf = (token: Token) => {
    if (token.kind === 'font') {
      return DEFAULT_FONT_STACK
    }
    if (token.kind === 'length') {
      return '24px'
    }
    const value = token.role ? base[token.role] ?? '' : ''

    return token.name === '--glass-bg' && value.length === 7 ? `${value}bd` : value
  }

  return (
    <div className="flex flex-col">
      {GROUPS.map((group) => (
        <SettingsSection key={group.id} label={t.dynamic(`settings.theme.group.${group.id}`, group.id)}>
          {group.tokens.map((token) => (
            <TokenRow
              key={token.name}
              token={token}
              value={themeVars[token.name]}
              base={baseOf(token)}
              overridden={isOverridden(token.name)}
              onSet={(value) => setOverride(token.name, value)}
              onReset={() => clearOverride(token.name)}
            />
          ))}
        </SettingsSection>
      ))}
    </div>
  )
}

const presets = Object.entries(ACCENT_PRESETS).map(([value, label]) => ({ value, label }))

const Accent = ({ themes }: { themes: Themes }) => {
  const t = useStrings(strings)
  const { accentColor, setOverride } = themes
  const accent = accentColor || ACCENT_COLOR_DEFAULT
  const other = !presets.some((preset) => preset.value.toLowerCase() === accent.toLowerCase())

  return (
    <SettingRow label={t('settings.theme.accent')} stacked>
      {({ labelId }) => (
        <Swatches swatches={presets} value={accent} onValueChange={(value) => setOverride(ACCENT_COLOR_VAR, value)} aria-labelledby={labelId} data-testid="setting-accent_color">
          <ArtworkColor color={safeColor(other ? accent : null)} className="contents">
            <label
              title={t('settings.theme.accent.other')}
              className={`relative flex size-[2.75rem] cursor-pointer items-center justify-center border-solid border-(length:--cb-rule-row) ${other ? 'border-text' : 'border-transparent hover:border-rule'} has-[:focus-visible]:outline-solid has-[:focus-visible]:outline-(length:--cb-interaction-focus-width) has-[:focus-visible]:outline-offset-(length:--cb-interaction-focus-offset) has-[:focus-visible]:outline-(color:--cb-interaction-focus-outline)`}
            >
              <span className="flex size-[2rem] items-center justify-center border border-solid border-rule/30 bg-(--artwork,transparent) text-text-soft">
                {!other && <Icon icon={PlusIcon} />}
              </span>
              <input
                type="color"
                aria-label={t('settings.theme.accent.other')}
                value={/^#[0-9a-f]{6}$/i.test(accent) ? accent : '#000000'}
                onChange={(event) => setOverride(ACCENT_COLOR_VAR, event.target.value)}
                data-testid="setting-accent_color-other"
                className="absolute inset-0 size-full cursor-pointer opacity-0"
              />
            </label>
          </ArtworkColor>
        </Swatches>
      )}
    </SettingRow>
  )
}

/*
  The look: which theme (light, dark or one of the account's own), the accent, and, folded away,
  the editor for a theme's colours and type. Editing the Light or Dark theme saves a copy as the
  account's own and switches to it; the copy can be renamed, duplicated, reset, copied out, pasted
  in and deleted from the theme's menu.
*/
const ThemeTab = () => {
  const t = useStrings(strings)
  const options = useThemeOptions()
  const themes = useCustomThemes(CardinalApp.MUSIC)
  const { theme, selectedCustomTheme, themeVars } = themes
  const [renaming, setRenaming] = useState<string | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [editing, setEditing] = useState(false)
  const name = (key: string, label: string) => (key === 'light' || key === 'dark' ? t(`settings.theme.${key}`) : label)

  return (
    <>
      <SettingsSection>
        <div className="flex items-end gap-xs">
          <Select
            label={t('settings.theme.theme')}
            value={theme in options ? theme : 'light'}
            options={Object.entries(options).map(([value, label]) => ({ value, label: name(value, label) }))}
            onValueChange={(value) => { if (value) themes.selectTheme(value) }}
            className="min-w-0 flex-1 sm:max-w-[20rem]"
            data-testid="setting-theme"
          />
          <MoreMenu
            label={t('settings.theme.more')}
            testId="theme-actions"
            actions={[
              { id: 'rename', label: t('settings.theme.rename'), disabled: !selectedCustomTheme, onSelect: () => setRenaming(selectedCustomTheme?.name ?? '') },
              { id: 'duplicate', label: t('settings.theme.duplicate'), onSelect: themes.duplicate },
              { id: 'copy', label: t('settings.theme.copy'), disabled: !selectedCustomTheme, onSelect: () => { void themes.copy() } },
              { id: 'paste', label: t('settings.theme.paste'), onSelect: () => { void themes.paste() } },
              { id: 'reset', label: t('settings.theme.reset'), disabled: !selectedCustomTheme || !Object.keys(themeVars).length, onSelect: themes.reset },
              { id: 'delete', label: t('settings.theme.delete'), disabled: !selectedCustomTheme, onSelect: () => setDeleting(true) },
            ]}
          />
        </div>
        <Accent themes={themes} />
      </SettingsSection>
      <Collapsible.Root open={editing} onOpenChange={setEditing} className="mt-l flex flex-col gap-s">
        <Collapsible.Trigger
          data-testid="theme-customize"
          className={`group flex w-fit cursor-pointer items-center gap-2xs border-0 bg-transparent p-0 type-label text-label ${focusRing}`}
        >
          <Icon icon={CaretRightIcon} className="transition-transform duration-fast ease-standard group-data-panel-open:rotate-90 motion-reduce:transition-none" />
          {t('settings.theme.customize')}
        </Collapsible.Trigger>
        <Collapsible.Panel className="flex flex-col gap-l">
          <p className="m-0 type-body-s text-text-soft">{t('settings.theme.customize.help')}</p>
          <Tokens themes={themes} />
        </Collapsible.Panel>
      </Collapsible.Root>
      <RenameDialog
        title={t('settings.theme.rename.title')}
        name={renaming}
        maxLength={THEME_NAME_MAX_LENGTH}
        onSave={(next) => {
          themes.rename(next)
          setRenaming(null)
        }}
        onClose={() => setRenaming(null)}
        testId="theme-rename"
      />
      <ConfirmDelete
        open={deleting && !!selectedCustomTheme}
        title={t('settings.theme.delete.title', { name: selectedCustomTheme?.name ?? '' })}
        message={t('settings.theme.delete.message')}
        onConfirm={themes.remove}
        onClose={() => setDeleting(false)}
        testId="theme-delete"
      />
    </>
  )
}

export default ThemeTab
