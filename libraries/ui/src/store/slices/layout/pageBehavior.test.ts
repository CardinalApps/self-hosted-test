import { describe, it, expect } from 'vitest'

import layoutSlice, { layoutActions, layoutSelectors } from './index'
import { PAGE_BEHAVIORS, PAGE_LAYOUT, resolvePageBehavior } from './constants'

const reducer = layoutSlice.reducer
const freshState = () => reducer(undefined, { type: '@@INIT' })
const asRoot = (layout: ReturnType<typeof freshState>) => ({ [layoutSlice.reducerPath]: layout })

describe('page behavior', () => {
  it('follows the layout when the page is not full bleed', () => {
    expect(resolvePageBehavior(PAGE_LAYOUT.procedural)).toBe(PAGE_BEHAVIORS[PAGE_LAYOUT.procedural])
    expect(resolvePageBehavior(PAGE_LAYOUT.full, false)).toBe(PAGE_BEHAVIORS[PAGE_LAYOUT.full])
  })

  // A full-bleed page runs under the sidebar rail, so the rail is locked shut and keeps its pill whatever the layout
  it('locks the sidebar shut for a full-bleed page on any layout', () => {
    const behavior = resolvePageBehavior(PAGE_LAYOUT.procedural, true)

    expect(behavior.forceSidebarCollapse).toBe(true)
    expect(behavior.showCollapseControl).toBe(false)
    expect(behavior.showBackground).toBe(true)
  })

  it('starts out not full bleed', () => {
    expect(freshState().fullBleed).toBe(false)
  })

  it('resolves the current behavior from the layout and the full-bleed flag', () => {
    const procedural = reducer(freshState(), layoutActions.setLayout(PAGE_LAYOUT.procedural))
    const bled = reducer(procedural, layoutActions.setFullBleed(true))

    expect(layoutSelectors.behavior(asRoot(procedural))).toBe(PAGE_BEHAVIORS[PAGE_LAYOUT.procedural])
    expect(layoutSelectors.behavior(asRoot(bled)).forceSidebarCollapse).toBe(true)
  })

  // The flag belongs to the page that set it; the next page without it must get its layout's behavior back
  it('drops the full-bleed behavior when a page clears the flag', () => {
    const bled = reducer(freshState(), layoutActions.setFullBleed(true))
    const cleared = reducer(bled, layoutActions.setFullBleed(false))

    expect(layoutSelectors.behavior(asRoot(cleared))).toBe(PAGE_BEHAVIORS[PAGE_LAYOUT.standard])
  })
})
