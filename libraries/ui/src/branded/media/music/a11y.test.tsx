import { composeStories } from '@storybook/react'
import type { ComponentType } from 'react'
import { act, cleanup, render } from '@testing-library/react'
import axe from 'axe-core'
import { Provider } from 'react-redux'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'

import { store } from '../../../store'
import * as ArtistTile from './ArtistTile/ArtistTile.stories'
import * as Beads from './Beads/Beads.stories'
import * as DiskMap from './DiskMap/DiskMap.stories'
import * as ReleaseCard from './ReleaseCard/ReleaseCard.stories'
import * as TrackRow from './TrackRow/TrackRow.stories'
import * as VirtualList from './VirtualList/VirtualList.stories'

// The music kit's stories through axe, as the branded layer's own a11y test runs the rest.
const modules: Record<string, Parameters<typeof composeStories>[0]> = { ArtistTile, Beads, DiskMap, ReleaseCard, TrackRow, VirtualList }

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

// jsdom has no ResizeObserver; the disk map measures its frame with one.
beforeAll(() => {
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver
})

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
