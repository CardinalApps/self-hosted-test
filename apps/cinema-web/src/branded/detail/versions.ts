import { probeCanPlay } from '@cardinalapps/ui/src/components/features/VideoPlayer/canPlay'
import type { CinemaResumeState, CinemaVersion } from '@cardinalapps/ui/src/store/types/cinema'

import { versionSourceShape } from '../../lib/cinemaSources'

type Resume = Pick<CinemaResumeState, 'videoId' | 'positionSeconds' | 'completed'> | null | undefined

type Playable = { versions?: CinemaVersion[], resume?: Resume }

// A resume record worth resuming: unfinished, and past the start.
export const resumes = <R extends { positionSeconds: number, completed: boolean }>(resume: R | null | undefined): resume is R => (
  !!resume && resume.completed !== true && (resume.positionSeconds ?? 0) > 0
)

// The version holding the resume point, else the first.
export const resumeVersion = (detail: Playable): number => {
  if (!resumes(detail.resume)) {
    return 0
  }
  const videoId = detail.resume.videoId
  const index = (detail.versions ?? []).findIndex((version) => version.parts.some((part) => part.videoId === videoId))

  return Math.max(0, index)
}

export type ResumePoint = { part: number, seconds: number, parts: number }

// Where this version resumes: which of its parts, and how far in. Null when it starts from the top.
export const resumePoint = (detail: Playable, versionIndex: number): ResumePoint | null => {
  const parts = detail.versions?.[versionIndex]?.parts ?? []

  if (!resumes(detail.resume)) {
    return null
  }
  const videoId = detail.resume.videoId
  const part = parts.findIndex((each) => each.videoId === videoId)

  return part < 0 ? null : { part, seconds: detail.resume.positionSeconds, parts: parts.length }
}

// Whether this browser can't play the version at all, asked of its first part. The web has no transcoder.
export const unplayable = (version?: CinemaVersion | null): boolean => {
  const shape = versionSourceShape(version ?? undefined)

  return !shape || probeCanPlay(shape) === 'no'
}
