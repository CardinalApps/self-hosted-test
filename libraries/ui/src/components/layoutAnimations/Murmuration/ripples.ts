/* Most ripples on the water at once; the shader's uniform array is this long */
export const MAX_RIPPLES = 32

/* Seconds a ripple lasts before it has faded to nothing */
export const RIPPLE_LIFE = 8

/* Touchdowns are rolled on a fixed grid of moments this many seconds apart, so the water never depends on the frame
   rate and any moment can be drawn on its own */
const SLOT = 0.1

export type Touchdown = {
  /* Where the ring starts, on the water plane */
  x: number
  y: number
  strength: number
}

const fract = (v: number) => v - Math.floor(v)
const hashN = (n: number, salt: number) => fract(Math.sin(n * 127.1 + salt * 311.7) * 43758.5453)

/* Decides when and where the flock touches the water. The leader's own touches come first, each at its exact moment.
   Then for each slot of time the chance of the flock touching down follows the song (rarely in the verse, many on
   the hook), and a touchdown's place is found once, from where the flock was at that moment, then kept. Packs the
   youngest rings for the shader: plane x, plane y, age, strength */
export class RippleSchedule {
  readonly data = new Float32Array(MAX_RIPPLES * 4)
  private memo = new Map<number, Touchdown | null>()
  private key = ''

  update(
    t: number,
    key: string,
    rate: (slotTime: number) => number,
    place: (slotTime: number, slot: number) => Touchdown,
    leader: (Touchdown & { at: number })[] = [],
  ): number {
    if (key !== this.key) {
      this.key = key
      this.memo.clear()
    }
    const newest = Math.floor(t / SLOT)
    const oldest = Math.ceil((t - RIPPLE_LIFE) / SLOT)
    for (const slot of this.memo.keys()) {
      if (slot < oldest || slot > newest) this.memo.delete(slot)
    }

    let count = 0
    for (const ripple of leader) {
      if (count >= MAX_RIPPLES || ripple.at > t) continue
      this.data[count * 4] = ripple.x
      this.data[count * 4 + 1] = ripple.y
      this.data[count * 4 + 2] = t - ripple.at
      this.data[count * 4 + 3] = ripple.strength
      count++
    }
    for (let slot = newest; slot >= oldest && count < MAX_RIPPLES; slot--) {
      if (!this.memo.has(slot)) {
        const at = slot * SLOT
        this.memo.set(slot, hashN(slot, 40) < rate(at) * SLOT ? place(at, slot) : null)
      }
      const ripple = this.memo.get(slot)
      if (ripple) {
        this.data[count * 4] = ripple.x
        this.data[count * 4 + 1] = ripple.y
        this.data[count * 4 + 2] = t - slot * SLOT
        this.data[count * 4 + 3] = ripple.strength
        count++
      }
    }
    return count
  }
}
