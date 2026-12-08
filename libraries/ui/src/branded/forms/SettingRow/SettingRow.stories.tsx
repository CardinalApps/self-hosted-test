import { useState } from 'react'
import type { Meta, StoryObj } from '@storybook/react'

import { ColorField } from '../ColorField'
import { NumberField } from '../NumberField'
import { Swatches } from '../Swatches'
import { Switch } from '../Switch'
import { SettingRow, SettingsSection } from './SettingRow'

const meta = {
  title: 'Branded/Forms/SettingRow',
  component: SettingRow,
  decorators: [(Story) => <div className="flex max-w-[40rem] flex-col p-l"><Story /></div>],
} satisfies Meta<typeof SettingRow>

export default meta

type Story = StoryObj<typeof meta>

const SWATCHES = [
  { value: '#cc4c43', label: 'Cardinal' },
  { value: '#dd6620', label: 'Creamsicle' },
  { value: '#0f6bdd', label: 'Casual' },
  { value: '#2da964', label: 'Fresh Breath' },
]

/** A tab of settings: sections under labels, a switch, a number, swatches and a colour. */
export const Settings: Story = {
  args: { label: '', children: () => null },
  render: () => {
    const [timeout, setTimeout] = useState(8000)
    const [accent, setAccent] = useState('#cc4c43')
    const [page, setPage] = useState('#ffffff')

    return (
      <>
        <SettingsSection label="Appearance">
          <Switch label="Glass" help="The header and player let the page show through." />
          <SettingRow label="Accent" stacked>
            {({ labelId }) => <Swatches swatches={SWATCHES} value={accent} onValueChange={setAccent} aria-labelledby={labelId} />}
          </SettingRow>
          <SettingRow label="Page">
            {({ labelId }) => <ColorField value={page} onCommit={setPage} aria-labelledby={labelId} />}
          </SettingRow>
        </SettingsSection>
        <SettingsSection label="Music Player">
          <SettingRow label="Playback timeout" help="How long a track may take to start before it's skipped.">
            {({ labelId, helpId }) => (
              <NumberField value={timeout} min={250} max={30000} step={250} unit="ms" onCommit={setTimeout} aria-labelledby={labelId} aria-describedby={helpId} />
            )}
          </SettingRow>
        </SettingsSection>
      </>
    )
  },
}
