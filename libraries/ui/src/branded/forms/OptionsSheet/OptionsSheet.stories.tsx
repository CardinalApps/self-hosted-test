import { useState } from 'react'
import type { Meta, StoryObj } from '@storybook/react'
import { Button } from '@cardinalapps/branding/button'

import { ChoiceList } from '../ChoiceList'
import { OptionsSheet, OptionsSheetProvider, useOptionsSheet } from './OptionsSheet'
import type { OptionsSpec } from './OptionsSheet'

const sort: OptionsSpec = {
  id: 'sort',
  title: 'Sort by',
  selectedId: 'added',
  options: [
    { id: 'title', label: 'Title' },
    { id: 'added', label: 'Recently added' },
    { id: 'released', label: 'Release date' },
    { id: 'watched', label: 'Last watched', detail: 'Only titles you have started', disabled: true },
    { id: 'long', label: 'A sort order whose name is far too long to fit on one line of the sheet', detail: 'And a detail line that runs on as well, past the end of the row' },
  ],
}

const Open = () => {
  const [open, setOpen] = useState(true)
  const [picked, setPicked] = useState(sort.selectedId)

  return (
    <div className="p-l">
      <Button onClick={() => setOpen(true)}>Sort: {picked}</Button>
      <OptionsSheet {...sort} selectedId={picked} open={open} onPick={setPicked} onClose={() => setOpen(false)} />
    </div>
  )
}

const ThroughProvider = () => {
  const open = useOptionsSheet()
  const [picked, setPicked] = useState<string>()

  return (
    <div className="flex items-center gap-s p-l">
      <Button onClick={() => open({ id: 'exit', title: 'Exit Cardinal Cinema?', options: [{ id: 'cancel', label: 'Cancel' }, { id: 'exit', label: 'Exit' }] }, setPicked)}>Open</Button>
      <span className="type-body text-text-soft">{picked}</span>
    </div>
  )
}

const meta = {
  title: 'Branded/Forms/Options sheet',
  component: Open,
} satisfies Meta<typeof Open>

export default meta

export const Sheet: StoryObj<typeof meta> = {}

export const FromAnywhere: StoryObj = {
  render: () => <OptionsSheetProvider><ThroughProvider /></OptionsSheetProvider>,
}

export const Choices: StoryObj = {
  render: () => (
    <div className="max-w-[40rem] p-l">
      <ChoiceList
        selectedId="basement"
        onPick={() => {}}
        choices={[
          { id: 'basement', label: 'Basement', detail: 'http://192.168.2.10:3080', aside: 'Current', asideTone: 'good', chevron: true },
          { id: 'cottage', label: 'Cottage', detail: 'Remote Access', aside: 'Not responding', asideTone: 'warning' },
          { id: 'demo', label: 'Demo Media Server', disabled: true },
        ]}
      />
    </div>
  ),
}
