import { useSelector } from 'react-redux'

import Card from '@cardinalapps/ui/src/components/layout/Card'
import Drawer from '@cardinalapps/ui/src/components/layout/Drawer'
import Select from '@cardinalapps/ui/src/components/forms/Select'
import ToggleSwitch from '@cardinalapps/ui/src/components/forms/ToggleSwitch'
import WrittenText from '@cardinalapps/ui/src/components/typography/WrittenText'

import { settingsSelectors } from '@cardinalapps/ui/src/store/slices/settings'
import set from '@cardinalapps/ui/src/store/slices/settings/thunks/set'
import sync from '@cardinalapps/ui/src/store/slices/settings/thunks/sync'
import { useAppDispatch } from '@cardinalapps/ui/src/hooks/useAppDispatch'
import useHasCapability from '@cardinalapps/ui/src/hooks/useHasCapability'
import { CardinalApp } from '@cardinalapps/ui/src/lib/env/cardinal'

import {
  UPTIME_INTERVAL_OPTIONS,
  UPTIME_PING_INTERVAL_SLUG,
} from '@cardinalapps/app-settings/src/admin/uptime_ping_interval'
import { UPTIME_GRACE_PERIOD_SLUG } from '@cardinalapps/app-settings/src/admin/uptime_grace_period'
import { UPTIME_RECOVERY_EMAIL_SLUG } from '@cardinalapps/app-settings/src/admin/uptime_recovery_email'

import i18n from './i18n.json'

type ConfigureUptimeDrawerProps = {
  onClose: () => void,
}

/* What Uptime watches for and how loudly it says so. Every choice is stored on this server and
   travels with the next check-in, so nothing here has its own save button — the Media Server
   re-registers its timer off the stored interval on its own. */
function ConfigureUptimeDrawer({ onClose }: ConfigureUptimeDrawerProps) {
  const dispatch = useAppDispatch()
  const settings = useSelector(settingsSelectors.current)
  const { lang } = settings
  const canUpdate = useHasCapability('ServerSettings.Update')

  const pingInterval = String(settings[UPTIME_PING_INTERVAL_SLUG] ?? '')
  const gracePeriod = String(settings[UPTIME_GRACE_PERIOD_SLUG] ?? '')
  const recoveryEmail = settings[UPTIME_RECOVERY_EMAIL_SLUG] === true

  const write = async (slug: string, value: unknown) => {
    await dispatch(set({
      settings: { [slug]: value },
      app: CardinalApp.ADMIN,
    }))

    await dispatch(sync(CardinalApp.ADMIN))
  }

  return (
    <Drawer
      className="configure-uptime-drawer"
      title={i18n['up.drawer.title'][lang]}
      onClose={onClose}
    >
      <Drawer.Section>
        <div className="drawer-section-heading">
          <p className="drawer-section-title">{i18n['up.drawer.interval.title'][lang]}</p>
        </div>

        <Card padding="thin">
          <p className="field-note">{i18n['up.drawer.interval.desc'][lang]}</p>

          <Select
            name={UPTIME_PING_INTERVAL_SLUG}
            multi={false}
            noGrow
            size="m"
            value={pingInterval}
            options={UPTIME_INTERVAL_OPTIONS}
            onChange={(value) => value && write(UPTIME_PING_INTERVAL_SLUG, value)}
          />
        </Card>
      </Drawer.Section>

      {/* Measured in the same units as the interval, so the two offer the same list */}
      <Drawer.Section>
        <div className="drawer-section-heading">
          <p className="drawer-section-title">{i18n['up.drawer.grace.title'][lang]}</p>
        </div>

        <Card padding="thin">
          <p className="field-note">{i18n['up.drawer.grace.desc'][lang]}</p>

          <Select
            name={UPTIME_GRACE_PERIOD_SLUG}
            multi={false}
            noGrow
            size="m"
            value={gracePeriod}
            options={UPTIME_INTERVAL_OPTIONS}
            onChange={(value) => value && write(UPTIME_GRACE_PERIOD_SLUG, value)}
          />
        </Card>
      </Drawer.Section>

      <Drawer.Section>
        <div className="drawer-section-heading">
          <p className="drawer-section-title">{i18n['up.drawer.recovery.title'][lang]}</p>
          <ToggleSwitch
            name={UPTIME_RECOVERY_EMAIL_SLUG}
            showActiveLabel
            labelAlign="left"
            value={recoveryEmail}
            disabled={!canUpdate}
            onChange={(value) => write(UPTIME_RECOVERY_EMAIL_SLUG, value)}
          />
        </div>

        <Card padding="thin">
          <WrittenText>
            <p className="field-note">{i18n['up.drawer.recovery.desc'][lang]}</p>
          </WrittenText>
        </Card>
      </Drawer.Section>
    </Drawer>
  )
}

export default ConfigureUptimeDrawer
