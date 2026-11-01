/* The brand's stepped hard shadow: one layer per pixel of depth, down and to the right, so a box reads as a solid
   extruded from the page. The colour stays a variable reference so any ancestor can recolour it. */
export function extrude(depth: number): string {
  const layers = Math.round(depth)
  if (layers <= 0) return 'none'

  return Array.from({ length: layers }, (_, i) => `${i + 1}px ${i + 1}px 0 var(--solid-depth-color)`).join(', ')
}
