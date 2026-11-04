/**
 * Where every segment of a session starts and ends, decided before FFmpeg runs, so the media
 * playlists can be complete VOD playlists from the first request. A player then sees the real
 * duration and seeks natively; a segment that isn't made yet is made on demand.
 */
export type SegmentPlan = {
  starts: number[],
  durations: number[],
  targetDuration: number,
  totalSeconds: number,
}

export const TARGET_SEGMENT_SECONDS = 6

// A last segment shorter than this joins the one before it
const MIN_TAIL_SECONDS = 1

// Keyframe times arrive in milliseconds; this keeps a 5.9995 s gap from counting as short
const BOUNDARY_TOLERANCE = 0.002

const MIN_KEYFRAME_GAP = 0.2

function finish(starts: number[], totalSeconds: number): SegmentPlan {
  if (starts.length > 1 && totalSeconds - starts[starts.length - 1] < MIN_TAIL_SECONDS) {
    starts.pop()
  }

  const durations = starts.map((start, index) => (index + 1 < starts.length ? starts[index + 1] : totalSeconds) - start)

  return {
    starts,
    durations,
    // RFC 8216: every EXTINF, rounded to the nearest integer, is at most the target duration
    targetDuration: Math.max(...durations.map((duration) => Math.round(duration))),
    totalSeconds,
  }
}

/**
 * For an encoded video track: the encoder is told to put a keyframe on every multiple of the
 * target, so the segments are a fixed grid.
 */
export function fixedPlan(totalSeconds: number, target = TARGET_SEGMENT_SECONDS): SegmentPlan {
  const starts: number[] = []

  for (let start = 0; start < totalSeconds; start += target) {
    starts.push(start)
  }

  return finish(starts.length ? starts : [0], totalSeconds)
}

/**
 * For a copied video track: segments can only start on the source's own keyframes, so each one
 * starts on the first keyframe at least `target` seconds after the previous start.
 */
export function keyframePlan(keyframes: number[], totalSeconds: number, target = TARGET_SEGMENT_SECONDS): SegmentPlan {
  const starts = [0]

  keyframes.forEach((keyframe, index) => {
    const next = keyframes[index + 1]

    // A run seeks a little past its first keyframe (COPY_SEEK_NUDGE), so that must not reach the next one
    const seekable = next === undefined || next - keyframe > MIN_KEYFRAME_GAP

    if (keyframe < totalSeconds && seekable && keyframe - starts[starts.length - 1] >= target - BOUNDARY_TOLERANCE) {
      starts.push(keyframe)
    }
  })

  return finish(starts, totalSeconds)
}

// The segment that holds a moment in the timeline.
export function segmentAt(plan: SegmentPlan, seconds: number): number {
  let low = 0
  let high = plan.starts.length - 1

  while (low < high) {
    const middle = Math.ceil((low + high) / 2)

    if (plan.starts[middle] <= seconds + BOUNDARY_TOLERANCE) {
      low = middle
    } else {
      high = middle - 1
    }
  }

  return low
}
