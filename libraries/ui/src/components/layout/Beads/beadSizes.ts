type SizedBead = { value?: number, size?: number }

/**
 * Each bead's size: its own `size` if it has one, else from `size` (the smallest) up to
 * `size × maxSizeRatio`, by where its value falls in the row's own range. A bead without a
 * positive value, or a row whose values are all equal, gets the smallest size.
 */
export const beadSizes = (beads: SizedBead[], size: number, maxSizeRatio: number): number[] => {
  const values = beads
    .map((bead) => bead.size === undefined ? bead.value : undefined)
    .filter((value): value is number => typeof value === 'number' && value > 0)
  const minValue = values.length ? Math.min(...values) : 0
  const maxValue = values.length ? Math.max(...values) : 0

  return beads.map((bead) => {
    if (typeof bead.size === 'number') return bead.size
    if (typeof bead.value !== 'number' || bead.value <= 0 || minValue === maxValue) return size
    const scale = (bead.value - minValue) / (maxValue - minValue)
    return size + size * (maxSizeRatio - 1) * scale
  })
}
