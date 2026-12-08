import { useEffect, useState } from 'react'

const listeners = new Set<(message: string) => void>()

/** Says `message` once, politely, through the player's live region. */
export const announce = (message: string) => {
  listeners.forEach((listener) => listener(message))
}

/*
  The player's one polite live region: the track that starts, play and pause, a queue row moved.
  Each message is a fresh node, so the same words twice are read twice.
*/
export const PlayerAnnouncer = () => {
  const [said, setSaid] = useState({ message: '', n: 0 })

  useEffect(() => {
    const listener = (message: string) => setSaid(({ n }) => ({ message, n: n + 1 }))
    listeners.add(listener)

    return () => {
      listeners.delete(listener)
    }
  }, [])

  return (
    <div role="status" aria-live="polite" aria-atomic="true" data-testid="player-announcer" className="sr-only">
      <span key={said.n}>{said.message}</span>
    </div>
  )
}
