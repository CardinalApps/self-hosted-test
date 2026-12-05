import { describe, expect, it } from 'vitest'

import { toBrandToast } from './ToastQueueBridge'

describe('toBrandToast', () => {
  it('maps the store toast type to a brand tone and keeps its id and time', () => {
    expect(toBrandToast({ toastId: 'a', title: 'Saved', type: 'success', ttl: 4000 }))
      .toEqual({ id: 'a', tone: 'good', title: 'Saved', timeout: 4000 })
  })

  it('reads a trusted HTML body as its text, clipped to the brand limit', () => {
    const toast = toBrandToast({ toastId: 'b', title: 'Network error', type: 'danger', trustedHtmlBody: `<p>Can't reach</p><p>${'x'.repeat(200)}</p>` })

    expect(toast.tone).toBe('bad')
    expect(toast.body?.startsWith("Can't reach x")).toBe(true)
    expect(toast.body?.length).toBe(120)
  })

  it('is information when the store gives no type', () => {
    expect(toBrandToast({ toastId: 'c', title: 'Hello' }).tone).toBe('info')
  })
})
