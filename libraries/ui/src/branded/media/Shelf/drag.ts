// How far the pointer travels before a press on the rail is a drag rather than a click.
export const DRAG_THRESHOLD = 6

// Velocity is read over the pointer's last moments, so a drag that stops before release doesn't fling.
const VELOCITY_WINDOW_MS = 100

// How far a fling carries on, as the time the release speed is kept up for.
const FLING_MS = 320

export type DragPointer = { pointerType: string, button: number }

// A mouse or pen, by its main button. Touch scrolls the rail natively.
export const takesDrag = ({ pointerType, button }: DragPointer) => (pointerType === 'mouse' || pointerType === 'pen') && button === 0

type Sample = { x: number, t: number }

export type Drag = {
  // The pointer moved to `x` at `t`: whether it's a drag yet, and where the rail scrolls to.
  move: (x: number, t: number) => { dragging: boolean, scrollLeft: number },
  // The pointer let go at `t`: whether it was a drag (its click is swallowed), and where the fling ends.
  release: (t: number) => { dragged: boolean, target: number },
}

/*
  One press on a rail, from where it began (pointer `x`, the rail's `scrollLeft`) to its release.
  The rail follows the pointer once it passes the threshold, and on release carries on in the
  direction it was going for a short fling, no further than `maxFling`.
*/
export const startDrag = (x: number, scrollLeft: number, t: number, maxFling = Infinity): Drag => {
  let dragging = false
  let current = scrollLeft
  let samples: Sample[] = [{ x, t }]

  return {
    move(nextX, nextT) {
      if (!dragging && Math.abs(nextX - x) > DRAG_THRESHOLD) {
        dragging = true
      }
      samples = [...samples.filter((sample) => nextT - sample.t <= VELOCITY_WINDOW_MS), { x: nextX, t: nextT }]
      if (dragging) {
        current = scrollLeft - (nextX - x)
      }

      return { dragging, scrollLeft: current }
    },
    release(t) {
      if (!dragging) {
        return { dragged: false, target: current }
      }
      const recent = samples.filter((sample) => t - sample.t <= VELOCITY_WINDOW_MS)
      const first = recent[0]
      const last = recent.at(-1)
      const elapsed = first && last ? last.t - first.t : 0
      const velocity = first && last && elapsed > 0 ? (last.x - first.x) / elapsed : 0
      const fling = Math.max(-maxFling, Math.min(maxFling, velocity * FLING_MS))

      return { dragged: true, target: current - fling }
    },
  }
}

// The snap position nearest `target`, among the rail's card positions.
export const nearestSnap = (target: number, points: number[]) => points.reduce(
  (best, point) => (Math.abs(point - target) < Math.abs(best - target) ? point : best),
  points[0] ?? target,
)
