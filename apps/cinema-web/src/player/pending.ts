import { useSyncExternalStore } from 'react'

/*
  A play that has been asked for and has no player yet: the TV opens its player at once and hydrates
  behind a spinner, and says there when the videos couldn't be loaded. The web's player only exists
  once the queue does, so the host shows this in its place.
*/
export type Pending =
  | { ticket: number, phase: 'loading', title: string }
  | { ticket: number, phase: 'failed', title: string, body: string, retry?: () => void }

let current: Pending | null = null
let tickets = 0
const listeners = new Set<() => void>()

const set = (next: Pending | null) => {
  current = next
  listeners.forEach((listener) => listener())
}

export const pending = {
  get: () => current,
  subscribe: (listener: () => void) => {
    listeners.add(listener)

    return () => {
      listeners.delete(listener)
    }
  },
  begin: (title: string): number => {
    tickets += 1
    set({ ticket: tickets, phase: 'loading', title })

    return tickets
  },
  // Whether this play is still the one wanted: a newer play, or closing, drops it.
  wanted: (ticket: number) => current?.ticket === ticket,
  fail: (ticket: number, title: string, body: string, retry?: () => void) => {
    if (current?.ticket === ticket) {
      set({ ticket, phase: 'failed', title, body, retry })
    }
  },
  end: (ticket: number) => {
    if (current?.ticket === ticket) {
      set(null)
    }
  },
  cancel: () => set(null),
}

export const usePending = () => useSyncExternalStore(pending.subscribe, pending.get, pending.get)
