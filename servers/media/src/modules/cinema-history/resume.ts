import { CinemaHistory } from './cinema-history.entity'
import { CinemaResumeState } from '../cinema/types'

// Where the player should pick up, or null when there is nothing to resume
export function buildResumeState(entry?: CinemaHistory | null): CinemaResumeState | null {
  if (!entry?.video) {
    return null
  }

  return {
    videoId: entry.video.videoId,
    positionSeconds: entry.positionSeconds,
    progress: entry.progress,
    completed: entry.completed,
    updatedAt: entry.updatedAt,
  }
}
