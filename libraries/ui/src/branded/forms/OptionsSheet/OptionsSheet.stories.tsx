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
    { id: 'long', label: 'A sort order whose name is far too long to fit on one line of the popout', detail: 'And a detail line that runs on as well, past the end of the row' },
  ],
}

const Open = () => {
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null)
  const [open, setOpen] = useState(true)
  const [picked, setPicked] = useState(sort.selectedId)

  return (
    <div className="p-l">
      <Button ref={setAnchor} onClick={() => setOpen((was) => !was)}>Sort: {picked}</Button>
      {anchor && <OptionsSheet {...sort} selectedId={picked} open={open} anchor={anchor} onPick={setPicked} onClose={() => setOpen(false)} />}
    </div>
  )
}

const ThroughProvider = () => {
  const open = useOptionsSheet()
  const [picked, setPicked] = useState<string>()

  return (
    <div className="flex items-center gap-s p-l">
      <Button
        onClick={(event) => open({
          id: 'history',
          title: 'History',
          options: [
            { id: 'sort-order', label: 'Sort order', detail: 'Newest first', chevron: true },
            { id: 'clear-all', label: 'Clear all history' },
          ],
        }, (id) => {
          if (id === 'sort-order') {
            return {
              spec: { id: 'sort-order', title: 'Sort order', selectedId: 'desc', options: [{ id: 'desc', label: 'Newest first' }, { id: 'asc', label: 'Oldest first' }] },
              onPick: setPicked,
            }
          }

          return {
            spec: { id: 'clear-all', kind: 'confirm', title: 'Clear all history?', message: 'Every viewing is removed, on every device.', cancel: { id: 'cancel', label: 'Cancel' }, confirm: { id: 'clear-all', label: 'Clear all' }, destructive: true },
            onPick: setPicked,
          }
        }, event)}
      >
        Options
      </Button>
      <span className="type-body text-text-soft">{picked}</span>
    </div>
  )
}

const meta = {
  title: 'Branded/Forms/Options popout',
  component: Open,
} satisfies Meta<typeof Open>

export default meta

export const Popout: StoryObj<typeof meta> = {}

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
