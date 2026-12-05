import { useEffect, useState } from 'react'

/*
  How long the mount sweep takes to cross the whole map: the last box's delay plus its own
  animation. After this the sweep is switched off, so that its per-box delay stops applying
  to anything else the box does.
*/
export const SWEEP_MS = 800

/**
 * Whether the map's mount sweep is still running: on for `SWEEP_MS` each time the blocks change,
 * while `animate` is on.
 */
export const useDiskMapSweep = (animate: boolean, blocks: unknown): boolean => {
  const [sweeping, setSweeping] = useState(animate)

  useEffect(() => {
    if (!animate) {
      return
    }

    setSweeping(true)
    const timer = setTimeout(() => setSweeping(false), SWEEP_MS)

    return () => clearTimeout(timer)
  }, [animate, blocks])

  return sweeping
}

/*
  Blocks in a group share one color, so without this a single-release map is a flat slab of
  one hue. Walking a short cycle of near-identical brightnesses per block keeps the
  individual files legible as texture while still holding together as one band. Five steps
  so no two neighbours match and the repeat is long enough not to look striped.
*/
export const SHADE_STEPS = [1, 0.91, 1.07, 0.96, 1.03]

// Each block's step in SHADE_STEPS, by its position within its own group.
export const blockShadeSteps = (blocks: { groupId: string }[]): number[] => {
  const countsByGroup = new Map<string, number>()

  return blocks.map((block) => {
    const ordinal = countsByGroup.get(block.groupId) ?? 0
    countsByGroup.set(block.groupId, ordinal + 1)
    return ordinal % SHADE_STEPS.length
  })
}
