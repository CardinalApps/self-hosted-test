import { useSelector } from 'react-redux'
import { MenuItem, MenuRadioGroup, MenuRadioItem } from '@cardinalapps/branding/menu'
import { ENABLE_GLASS } from '@cardinalapps/app-settings/src/common/enable_glass'
import { THEME_SLUG } from '@cardinalapps/app-settings/src/common/theme'
import useThemeOptions from '@cardinalapps/ui/src/components/features/SettingsPanel/ThemeEditor/useThemeOptions'
import useSaveSetting from '@cardinalapps/ui/src/components/features/SettingsPanel/useSaveSetting'
import { useStrings } from '@cardinalapps/ui/src/hooks/useStrings'
import { CardinalApp } from '@cardinalapps/ui/src/lib/env/cardinal'
import { settingsSelectors } from '@cardinalapps/ui/src/store/slices/settings'

import strings from '../i18n'

const segment = [
  'min-w-0 flex-1 basis-[4.5rem] justify-center px-xs py-2xs type-body-s text-text-body',
  'border-solid border-(length:--cb-rule-row) border-transparent',
  'data-checked:border-rule data-checked:font-semibold data-checked:text-text',
  '[&_[data-slot=menu-radio-item-chosen]]:hidden [&>span]:flex-none [&>span]:truncate',
].join(' ')

// Drawn as the settings panel's Switch is: off an outline with a hollow thumb, on ink with a paper thumb.
const switchShape = 'rounded-[calc(infinity*var(--cb-radius-card))] border-solid border-(length:--cb-rule-row)'

/*
  The legacy menu's quick settings in one row: the theme (Light, Dark, and any custom theme, as
  its select offered) as segments, and Glass as a switch at the end. Saved as the legacy menu
  saved them.
*/
const AppearanceRow = () => {
  const t = useStrings(strings)
  const save = useSaveSetting(CardinalApp.MUSIC)
  const options = useThemeOptions()
  const { theme, enable_glass: glass } = useSelector(settingsSelectors.current) as { theme?: string, enable_glass?: boolean }

  return (
      <div className="mt-xs flex items-center gap-xs px-2xs" data-testid="user-menu-appearance">
        <MenuRadioGroup
          label={t('branded.appearance.theme')}
          value={theme ?? 'light'}
          onValueChange={(value: string) => save(THEME_SLUG, value)}
          className="flex min-w-0 flex-1 flex-row flex-wrap gap-[calc(var(--cb-space-2xs)/2)] [&>:first-child]:sr-only"
        >
          {Object.entries(options).map(([value, name]) => (
            <MenuRadioItem key={value} value={value} closeOnClick={false} className={segment} data-testid={`appearance-${value.startsWith('custom:') ? 'custom' : value}`}>{name}</MenuRadioItem>
          ))}
        </MenuRadioGroup>
        <MenuItem
          role="menuitemcheckbox"
          aria-checked={Boolean(glass)}
          closeOnClick={false}
          onClick={() => save(ENABLE_GLASS, !glass)}
          data-testid="appearance-glass"
          className="w-auto flex-none gap-xs px-xs py-2xs type-body-s"
        >
          {t('branded.appearance.glass')}
          <span aria-hidden="true" className={`relative inline-flex h-[1rem] w-[1.75rem] shrink-0 items-center ${switchShape} transition-colors duration-fast ease-standard motion-reduce:transition-none ${glass ? 'border-text bg-text' : 'border-text-soft bg-transparent'}`}>
            <span className={`absolute size-[0.625rem] ${switchShape} transition-[inset-inline-start,background-color,border-color] duration-fast ease-standard motion-reduce:transition-none ${glass ? 'start-[0.875rem] border-ground bg-ground' : 'start-[0.125rem] border-text-soft bg-transparent'}`} />
          </span>
        </MenuItem>
      </div>
  )
}

export default AppearanceRow
