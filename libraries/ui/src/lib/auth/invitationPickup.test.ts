import { describe, it, expect, beforeEach, vi } from 'vitest'

// The module captures the code at import time, so each test arrives at its URL and then imports it
const arriveAt = async (path: string) => {
  window.history.replaceState(null, '', path)
  vi.resetModules()
  return await import('./invitationPickup')
}

beforeEach(() => {
  sessionStorage.clear()
  window.history.replaceState(null, '', '/')
})

describe('picking up an invitation code from the URL', () => {
  it('holds the code for the sign-in', async () => {
    const { pendingInvitationCode } = await arriveAt('/login?invite=buaflq')

    expect(pendingInvitationCode()).toBe('buaflq')
  })

  // A code left in the address bar lands in history, bookmarks and the server's access logs
  it('takes the code out of the URL', async () => {
    await arriveAt('/login?invite=buaflq')

    expect(window.location.search).toBe('')
    expect(window.location.pathname).toBe('/login')
  })

  it('keeps every other parameter and the hash', async () => {
    await arriveAt('/login?next=%2Fusers&invite=buaflq&lang=en#section')

    const params = new URLSearchParams(window.location.search)

    expect(params.get('invite')).toBeNull()
    expect(params.get('next')).toBe('/users')
    expect(params.get('lang')).toBe('en')
    expect(window.location.hash).toBe('#section')
  })

  it('replaces the history entry rather than adding one', async () => {
    const length = window.history.length

    await arriveAt('/login?invite=buaflq')

    expect(window.history.length).toBe(length)
  })

  it('leaves a URL without a code untouched', async () => {
    const { pendingInvitationCode } = await arriveAt('/login?next=%2Fusers')

    expect(pendingInvitationCode()).toBeUndefined()
    expect(window.location.search).toBe('?next=%2Fusers')
  })

  it('still strips the code when it cannot be stored', async () => {
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('storage disabled')
    })

    try {
      const { pendingInvitationCode } = await arriveAt('/login?invite=buaflq')

      expect(window.location.search).toBe('')
      expect(pendingInvitationCode()).toBeUndefined()
    } finally {
      setItem.mockRestore()
    }
  })
})

describe('clearPendingInvitationCode', () => {
  it('forgets the held code', async () => {
    const { clearPendingInvitationCode, pendingInvitationCode } = await arriveAt('/login?invite=buaflq')

    clearPendingInvitationCode()

    expect(pendingInvitationCode()).toBeUndefined()
  })
})
