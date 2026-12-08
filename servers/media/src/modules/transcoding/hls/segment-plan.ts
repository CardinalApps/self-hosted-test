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

export type KeyframePlanOptions = {
  target?: number,
  // Where each keyframe starts in the file, with the file's size: what keeps segments under maxBytes
  positions?: number[],
  fileSize?: number,
  maxBytes?: number,
  // Bits per second of everything that isn't the video (audio, subtitles), interleaved with it
  otherBitrate?: number,
}

export type CopyPlan = SegmentPlan & {
  // Estimated video bytes of each segment, when the keyframes' positions are known
  segmentBytes?: number[],
}

// Roku asks for HLS segments under ten seconds
export const MAX_SEGMENT_SECONDS = 10

// Boundaries are looked for this far ahead; a longer gap between keyframes is taken as it is
const LOOKAHEAD_SECONDS = 30

type Boundary = { time: number, index: number }

/**
 * For a copied video track: segments can only start on the source's own keyframes. Of all the
 * ways to cut on them, this picks the one closest to `target`-second segments that keeps every
 * segment under ten seconds, and under `maxBytes`, as far as the keyframes allow: x265's 250-frame
 * GOPs leave some segments over ten seconds, and a 70 Mb/s scene with them is far over 20 MB.
 */
export function keyframePlan(keyframes: number[], totalSeconds: number, options: KeyframePlanOptions = {}): CopyPlan {
  const { target = TARGET_SEGMENT_SECONDS, positions, fileSize, maxBytes, otherBitrate = 0 } = options
  const located = !!positions && positions.length === keyframes.length

  // A run seeks a little past its first keyframe (COPY_SEEK_NUDGE), so that must not reach the next one
  const usable = keyframes
    .map((time, index) => ({ time, index }))
    .filter(({ time, index }) => time > BOUNDARY_TOLERANCE && time < totalSeconds && (keyframes[index + 1] === undefined || keyframes[index + 1] - time > MIN_KEYFRAME_GAP))

  // The start, every usable keyframe, and the end of the file
  const nodes: Boundary[] = [{ time: 0, index: keyframes.length && keyframes[0] <= BOUNDARY_TOLERANCE ? 0 : -1 }, ...usable, { time: totalSeconds, index: -2 }]

  const bytesBetween = (from: Boundary, to: Boundary) => {
    if (!located) {
      return 0
    }
    const start = from.index < 0 ? 0 : positions[from.index]
    const end = to.index === -2 ? (fileSize ?? start) : positions[to.index]
    return Math.max(0, end - start - (to.time - from.time) * otherBitrate / 8)
  }

  /*
    Lower is better: a little per segment, more the further from the target (the last one may be
    short), and far more for ten seconds or over, or over the byte limit, growing with the excess
    so that a segment that can't fit is still made as small as the keyframes allow.
  */
  const cost = (from: Boundary, to: Boundary) => {
    const seconds = to.time - from.time
    const last = to.index === -2
    const off = Math.max(0, seconds - target) + (last ? 0 : Math.max(0, target - seconds))
    const overTime = seconds >= MAX_SEGMENT_SECONDS - BOUNDARY_TOLERANCE ? 1 + seconds - MAX_SEGMENT_SECONDS : 0
    const bytes = maxBytes ? bytesBetween(from, to) : 0
    const overBytes = maxBytes && bytes > maxBytes ? bytes / maxBytes : 0
    return 0.1 + 2 * off / target + 100 * overTime ** 2 + 1000 * overBytes ** 2
  }

  const best = new Array<number>(nodes.length).fill(Infinity)
  const previous = new Array<number>(nodes.length).fill(-1)
  best[0] = 0

  for (let from = 0; from < nodes.length - 1; from++) {
    if (best[from] === Infinity) {
      continue
    }

    for (let to = from + 1; to < nodes.length; to++) {
      const seconds = nodes[to].time - nodes[from].time

      if (seconds > LOOKAHEAD_SECONDS && to > from + 1) {
        break
      }

      const total = best[from] + cost(nodes[from], nodes[to])

      if (total < best[to]) {
        best[to] = total
        previous[to] = from
      }
    }
  }

  const chosen: Boundary[] = []

  for (let node = previous[nodes.length - 1]; node > 0; node = previous[node]) {
    chosen.unshift(nodes[node])
  }

  chosen.unshift(nodes[0])

  const plan: CopyPlan = finish(chosen.map((boundary) => boundary.time), totalSeconds)

  if (located) {
    const kept = chosen.slice(0, plan.starts.length)
    plan.segmentBytes = kept.map((boundary, segment) => bytesBetween(boundary, segment + 1 < kept.length ? kept[segment + 1] : nodes[nodes.length - 1]))
  }

  return plan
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
