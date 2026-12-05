import { composeStories } from '@storybook/react'
import type { ComponentType } from 'react'
import { act, cleanup, render } from '@testing-library/react'
import axe from 'axe-core'
import { Provider } from 'react-redux'
import { afterEach, describe, expect, it } from 'vitest'

import { store } from '../../../store'
import * as TrackLine from './Queue/TrackLine.stories'
import * as Visualizer from './Visualizer/Visualizer.stories'

/*
  The playback sidebar's pieces through axe, as the branded kit's own sweep does (a11y.test.tsx
  beside the kit). The column itself needs a server, so it's checked in the running app.
*/
const modules: Record<string, Parameters<typeof composeStories>[0]> = { TrackLine, Visualizer }

const annotations = {
  decorators: [(Story: () => React.ReactElement) => <Provider store={store}><Story /></Provider>],
}

const options: axe.RunOptions = {
  runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] },
  rules: {
    'color-contrast': { enabled: false },
    region: { enabled: false },
    'landmark-one-main': { enabled: false },
    'page-has-heading-one': { enabled: false },
  },
}

afterEach(cleanup)

describe.each(Object.entries(modules))('%s', (_name, module) => {
  const stories = Object.entries(composeStories(module, annotations)) as [string, ComponentType][]

  it.each(stories)('%s has no axe violations', async (_story, Story) => {
    const { baseElement } = render(<Story />)
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)))

    const { violations } = await axe.run(baseElement, options)

    expect(violations.map(({ id, nodes }) => `${id}: ${nodes.map((node) => node.target.join(' ')).join(', ')}`)).toEqual([])
  })
})
