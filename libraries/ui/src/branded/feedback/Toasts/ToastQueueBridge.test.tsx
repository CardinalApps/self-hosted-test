import { describe, expect, it } from 'vitest'

import { httpFailure, toBrandToast } from './ToastQueueBridge'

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

describe('httpFailure', () => {
  it('reads a failed request\'s toast as its status, dropping a stock phrase and the request line', () => {
    expect(httpFailure({ toastId: 'd', type: 'danger', title: '404 - Not Found', trustedHtmlBody: '<code>GET /api/v1/music/artist/x</code>' }))
      .toEqual({ status: 404 })
  })

  it('keeps a message the server wrote itself', () => {
    expect(httpFailure({ toastId: 'e', type: 'danger', title: '409 - That playlist already exists', trustedHtmlBody: '<code>POST /api/v1/playlists</code>' }))
      .toEqual({ status: 409, message: 'That playlist already exists' })
  })

  it('is nothing answering for a network error', () => {
    expect(httpFailure({ toastId: 'f', type: 'danger', title: 'Network Error' })).toEqual({ status: 0 })
  })

  it('leaves the app\'s own toasts alone', () => {
    expect(httpFailure({ toastId: 'g', type: 'danger', title: 'Network error', trustedHtmlBody: '<p>Media Server did not respond to health check.</p>' })).toBeNull()
    expect(httpFailure({ toastId: 'h', type: 'success', title: '200 - OK' })).toBeNull()
  })
})
