import { composeStories } from '@storybook/react'
import type { ComponentType } from 'react'
import { act, cleanup, render } from '@testing-library/react'
import axe from 'axe-core'
import { Provider } from 'react-redux'
import { afterEach, describe, expect, it } from 'vitest'

import { store } from '../store'
import { Toasts } from './feedback/Toasts'
import * as EmptyState from './feedback/EmptyState/EmptyState.stories'
import * as StateView from './feedback/StateView/StateView.stories'
import * as Checkbox from './forms/Checkbox/Checkbox.stories'
import * as OptionsSheet from './forms/OptionsSheet/OptionsSheet.stories'
import * as Progress from './forms/Progress/Progress.stories'
import * as SegmentedControl from './forms/SegmentedControl/SegmentedControl.stories'
import * as Slider from './forms/Slider/Slider.stories'
import * as Switch from './forms/Switch/Switch.stories'
import * as Backdrop from './media/Backdrop/Backdrop.stories'
import * as PosterCard from './media/PosterCard/PosterCard.stories'
import * as Shelf from './media/Shelf/Shelf.stories'
import * as PlayerChrome from './players/PlayerChrome/PlayerChrome.stories'
import * as AppShell from './shell/AppShell/AppShell.stories'

/*
  Every story of the finished branded components, run through axe: roles, names, landmarks, list
  and ARIA structure. jsdom draws nothing, so contrast and focus rings are left to the Storybook
  sweep in a real browser.
*/
const modules: Record<string, Parameters<typeof composeStories>[0]> = { EmptyState, StateView, Checkbox, OptionsSheet, Progress, SegmentedControl, Slider, Switch, Backdrop, PosterCard, Shelf, PlayerChrome, AppShell }

const annotations = {
  decorators: [(Story: () => React.ReactElement) => <Provider store={store}><Toasts><Story /></Toasts></Provider>],
}

const options: axe.RunOptions = {
  runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] },
  rules: {
    'color-contrast': { enabled: false },
    // A story is a fragment of a page: it has no main landmark or h1 of its own.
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
    // Base UI's popups mount a tick after their trigger.
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)))

    const { violations } = await axe.run(baseElement, options)

    expect(violations.map(({ id, nodes }) => `${id}: ${nodes.map((node) => node.target.join(' ')).join(', ')}`)).toEqual([])
  })
})
