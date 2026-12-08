import type { Meta, StoryObj } from '@storybook/react'
import { useState } from 'react'

import { Checkbox } from './Checkbox'

const meta = {
  title: 'Branded/Forms/Checkbox',
  component: Checkbox,
  args: { label: 'Include specials' },
  decorators: [(Story) => <div className="flex max-w-[48ch] flex-col gap-m p-l"><Story /></div>],
} satisfies Meta<typeof Checkbox>

export default meta

type Story = StoryObj<typeof meta>

export const Unchecked: Story = {}

export const Checked: Story = { args: { defaultChecked: true } }

export const Indeterminate: Story = { args: { label: 'Select all', indeterminate: true } }

export const WithHelp: Story = { args: { defaultChecked: true, help: 'Specials appear as season 0, before the first season.' } }

export const DisabledUnchecked: Story = { args: { disabled: true } }

export const DisabledChecked: Story = { args: { disabled: true, defaultChecked: true } }

const LIBRARIES = ['Films', 'Television', 'Home videos']

const SelectAll = () => {
  const [chosen, setChosen] = useState<string[]>(['Films'])
  const all = chosen.length === LIBRARIES.length

  return (
    <div className="flex flex-col gap-xs">
      <Checkbox
        label="All libraries"
        checked={all}
        indeterminate={chosen.length > 0 && !all}
        onCheckedChange={(checked) => setChosen(checked ? LIBRARIES : [])}
      />
      <div className="flex flex-col gap-xs pl-m">
        {LIBRARIES.map((library) => (
          <Checkbox
            key={library}
            label={library}
            checked={chosen.includes(library)}
            onCheckedChange={(checked) => setChosen((was) => checked ? [...was, library] : was.filter((name) => name !== library))}
          />
        ))}
      </div>
    </div>
  )
}

/** A parent that is ticked, dashed or clear as its list is. */
export const SelectAllList: Story = { render: () => <SelectAll /> }
