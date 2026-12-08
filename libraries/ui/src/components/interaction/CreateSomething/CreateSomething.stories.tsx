import { useState } from 'react'
import type { Meta, StoryObj } from '@storybook/react'

import CreateSomething from './CreateSomething'

const meta = {
  title: 'Interaction/CreateSomething',
  component: CreateSomething,
  argTypes: {},
} satisfies Meta<typeof CreateSomething>
type Story = StoryObj<typeof meta>

export const Default: Story = {
  args: {
    onChange: (value) => console.log(value),
    onSubmit: (value) => console.log(value),
  },
}

/**
 * Where the button is meant to live: the bottom corner of a page, with the
 * form opening upwards into it.
 */
export function InPageCorner() {
  return (
    <div style={{ height: '80vh', position: 'relative' }}>
      <p>The button opens its form above itself. Below 768px it re-parks itself above the app frame&apos;s mobile nav button.</p>
      <div style={{ position: 'absolute', right: '30px', bottom: '30px' }}>
        <CreateSomething onSubmit={(value) => console.log(value)} />
      </div>
    </div>
  )
}

export function Clear() {
  const [clear, setClear] = useState({ isSuccess: false })
  const simulateAsync = () => {
    setClear({ isSuccess: true })
    setTimeout(() => setClear({ isSuccess: false }))
  }
  return (
    <>
      <p>An async RTK query call will be simulated when the value is submitted to test the automatic clear feature.</p>
      <CreateSomething
        onSubmit={() => simulateAsync()}
        rtkResult={clear}
      />
    </>
  )
}

export default meta
