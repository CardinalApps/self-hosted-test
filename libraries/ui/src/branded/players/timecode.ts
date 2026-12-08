// 1:02:13 past the hour, else 12:34, as the TV writes every time the player shows.
export const timecode = (seconds: number): string => {
  const whole = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0))
  const h = Math.floor(whole / 3600)
  const m = Math.floor((whole % 3600) / 60)
  const s = String(whole % 60).padStart(2, '0')

  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`
}

// What's left, as the transport writes it: `-1:27:48`.
export const remaining = (position: number, duration: number): string => (
  duration > 0 ? `-${timecode(Math.max(0, duration - position))}` : ''
)
