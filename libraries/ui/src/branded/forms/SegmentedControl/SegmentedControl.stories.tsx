import type { Meta, StoryObj } from '@storybook/react'
import { FilmSlateIcon, TelevisionIcon } from '@cardinalapps/branding/icon'
import { useState } from 'react'

import { SegmentedControl } from './SegmentedControl'

const meta = {
  title: 'Branded/Forms/SegmentedControl',
  component: SegmentedControl,
  decorators: [(Story) => <div className="flex flex-col gap-m p-l"><Story /></div>],
} satisfies Meta<typeof SegmentedControl>

export default meta

type Story = StoryObj<typeof meta>

const SORTS = [
  { value: 'added', label: 'Recently added' },
  { value: 'title', label: 'Title' },
  { value: 'year', label: 'Year' },
]

export const Text: Story = { args: { label: 'Sort by', options: SORTS, defaultValue: 'added' } }

export const WithIcons: Story = {
  args: {
    label: 'Show',
    defaultValue: 'films',
    options: [
      { value: 'films', label: 'Films', icon: FilmSlateIcon },
      { value: 'shows', label: 'Shows', icon: TelevisionIcon },
    ],
  },
}

export const IconsOnly: Story = {
  args: {
    label: 'Show',
    defaultValue: 'shows',
    options: [
      { value: 'films', label: 'Films', icon: FilmSlateIcon, iconOnly: true },
      { value: 'shows', label: 'Shows', icon: TelevisionIcon, iconOnly: true },
    ],
  },
}

export const OneDisabled: Story = {
  args: { label: 'Sort by', defaultValue: 'title', options: [...SORTS.slice(0, 2), { ...SORTS[2], disabled: true }] },
}

export const Disabled: Story = { args: { label: 'Sort by', options: SORTS, defaultValue: 'added', disabled: true } }

const Controlled = () => {
  const [sort, setSort] = useState('title')

  return (
    <div className="flex flex-col gap-xs">
      <SegmentedControl label="Sort by" options={SORTS} value={sort} onValueChange={setSort} />
      <p className="type-body-s text-text-soft">Sorted by {sort}</p>
    </div>
  )
}

export const ControlledValue: StoryObj = { render: () => <Controlled /> }
