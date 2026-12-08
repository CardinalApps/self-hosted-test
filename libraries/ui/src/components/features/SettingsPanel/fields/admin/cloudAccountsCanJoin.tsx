import { getSetting } from '@cardinalapps/app-settings/src'

import ToggleSwitch from '../../../../forms/ToggleSwitch'

const cloudAccountsCanJoin = (app, lang) => {
  const fieldFactory = getSetting('cloud_accounts_can_join')
  const field = fieldFactory(app, lang)

  return Object.freeze({
    ...field,
    app: null,
    render: ({ value, onChange }) => {
      return (
        <ToggleSwitch
          value={value}
          onChange={(v) => onChange(v, null)}
          layout="box"
          title={field.label}
          description={field.description}
        />
      )
    },
  })
}

export default cloudAccountsCanJoin
