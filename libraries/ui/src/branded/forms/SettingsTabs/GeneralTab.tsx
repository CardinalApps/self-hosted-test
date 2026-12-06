import type { AllSettingsSlugs } from '@cardinalapps/app-settings/src'

import useSettingAccess from '../../../components/features/SettingsPanel/useSettingAccess'
import { useStrings } from '../../../hooks/useStrings'
import type { CardinalApp } from '../../../lib/env/cardinal'
import { SettingsSection } from '../SettingRow'
import { Switch } from '../Switch'

import strings from './i18n'
import { useSetting } from './useSetting'

// The account-wide settings an app's General tab can offer, by section, in the order they are shown.
const SECTIONS = [
  {
    id: 'appearance',
    rows: [
      { slug: 'enable_glass', label: 'glass', help: true },
      { slug: 'floating_playback_sidebar', label: 'floating-sidebar', help: true },
    ],
  },
  {
    id: 'behavior',
    rows: [
      { slug: 'open_apps_in_new_tab', label: 'new-tab', help: false },
      { slug: 'enable_custom_context_menu', label: 'context-menu', help: true },
      { slug: 'developer_mode', label: 'developer-mode', help: false },
    ],
  },
] as const

export type GeneralSetting = typeof SECTIONS[number]['rows'][number]['slug']

const Row = ({ app, slug, label, help }: { app: CardinalApp, slug: GeneralSetting, label: string, help: boolean }) => {
  const t = useStrings(strings)
  const [value, save] = useSetting<boolean>(slug as AllSettingsSlugs, app)

  return (
    <Switch
      label={t.dynamic(`settings.general.${label}`, slug)}
      help={help ? t.dynamic(`settings.general.${label}.help`, '') : undefined}
      checked={!!value}
      onCheckedChange={save}
      data-testid={`setting-${slug}`}
    />
  )
}

export type GeneralTabProps = {
  app: CardinalApp,
  // The settings that mean something in this app. The tab keeps its own order and sections.
  settings: readonly GeneralSetting[],
}

/*
  The settings that apply in every Cardinal app the account opens: each is stored for the account
  on the Media Server, not for this app. A setting the account may not save is left out, as the
  legacy panel left it out, and so is a section left with nothing in it.
*/
export const GeneralTab = ({ app, settings }: GeneralTabProps) => {
  const t = useStrings(strings)
  const canSave = useSettingAccess()

  return SECTIONS.map(({ id, rows }) => {
    const shown = rows.filter(({ slug }) => settings.includes(slug) && canSave(slug))
    if (!shown.length) {
      return null
    }

    return (
      <SettingsSection key={id} label={t.dynamic(`settings.general.${id}`, id)}>
        {shown.map((row) => <Row key={row.slug} app={app} {...row} />)}
      </SettingsSection>
    )
  })
}
