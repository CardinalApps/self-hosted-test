import { describe, expect, it, vi } from 'vitest'

import { store } from '../../../index'
import { settingsSelectors } from '..'
import set from './set'

const { api } = vi.hoisted(() => ({ api: vi.fn() }))

vi.mock('../../../../lib/mediaServer/mediaServerAPI', async (importOriginal) => ({
  ...await importOriginal<typeof import('../../../../lib/mediaServer/mediaServerAPI')>(),
  default: api,
}))

const current = () => settingsSelectors.current(store.getState()) as Record<string, unknown>

describe('saving a setting', () => {
  it('stores the setting once the server has it', async () => {
    api.mockResolvedValueOnce({})

    await store.dispatch(set({ settings: { developer_mode: true }, app: 'cinema' as never }))

    expect(api).toHaveBeenLastCalledWith('/settings', 'PATCH', expect.objectContaining({ body: { settings: { developer_mode: true }, app: 'cinema' } }))
    expect(current().developer_mode).toBe(true)
  })

  it('keeps what was saved when the server refuses, and says so', async () => {
    api.mockRejectedValueOnce(new Error('500'))
    const toasts = store.getState().toast.queue.length

    const result = await store.dispatch(set({ settings: { developer_mode: false }, app: 'cinema' as never }))

    expect(set.rejected.match(result)).toBe(true)
    expect(current().developer_mode).toBe(true)
    expect(store.getState().toast.queue.length).toBe(toasts + 1)
  })
})
