import { describe, expect, it } from 'vitest'

import toastSlice, { toastActions } from '.'
import { globalActions } from '../../constants/actions'

describe('toast slice', () => {
  it('empties the queue on the global reset', () => {
    const queued = toastSlice.reducer(undefined, toastActions.addToQueue({ title: 'Saved' }))

    const reset = toastSlice.reducer(queued, { type: globalActions.RESET })

    expect(reset.queue).toEqual([])
  })
})
