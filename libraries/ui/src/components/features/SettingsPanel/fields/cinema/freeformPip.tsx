import { getSetting } from '@cardinalapps/app-settings/src'

import ToggleSwitch from '../../../../forms/ToggleSwitch'

const freeformPip = (app, lang) => {
  const fieldFactory = getSetting('freeform_pip')
  const field = fieldFactory(app, lang)

  return Object.freeze({
    ...field,
    render: ({ value, onChange }) => {
      return (
        <ToggleSwitch
          value={value}
          onChange={onChange}
          layout="box"
          title={field.label}
          description={field.description}
        />
      )
    },
  })
}

export default freeformPip
