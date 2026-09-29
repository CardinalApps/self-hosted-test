const pad = (value: number) => String(value).padStart(2, '0')

/* A position as a clock. Hours appear when the film is long enough to have any, so every time
   shown for one film has the same shape and the readout does not jump as it plays. */
export const formatTime = (seconds: number, durationSeconds = seconds): string => {
  const total = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0))
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const secs = total % 60

  if (durationSeconds >= 3600) {
    return `${hours}:${pad(minutes)}:${pad(secs)}`
  }

  return `${minutes}:${pad(secs)}`
}
