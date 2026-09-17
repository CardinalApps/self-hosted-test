// A runtime as a viewer reads it: 1h 52m, 8m, or seconds for the short clips a library also holds
export const formatDuration = (seconds?: number): string => {
  const total = Math.max(0, Math.round(seconds || 0))

  if (total < 60) {
    return `${total}s`
  }

  const hours = Math.floor(total / 3600)
  const minutes = Math.round((total % 3600) / 60)

  return hours ? `${hours}h ${minutes}m` : `${minutes}m`
}

// A position on the clock, as a resume label shows it: 12:34, or 1:02:03 past the hour
export const formatTimecode = (seconds?: number): string => {
  const total = Math.max(0, Math.floor(seconds || 0))
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const secs = total % 60
  const padded = (value: number) => String(value).padStart(2, '0')

  return hours ? `${hours}:${padded(minutes)}:${padded(secs)}` : `${minutes}:${padded(secs)}`
}
