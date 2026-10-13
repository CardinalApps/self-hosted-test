/* The glitch: every few seconds the paint briefly shows itself to be a simulation. Small patches of the
   picture tear, smear, pixelate or swap colour, and some flash the flat-shaded triangle mesh the paint is
   "rendered" on, draped over the wash's own height field. Between bursts nothing extra is drawn at all. */

/* What's inside a patch changes this many times a second, so it steps like a broken decoder instead of
   moving smoothly */
const STEP_HZ = 18

/* Where the patches sit changes this many times a second, slower than their contents, so a patch holds
   still long enough to read as a patch rather than noise */
const LAYOUT_HZ = 6

/* The first burst lands this soon after the clock starts, so the opening shows the effect once */
const BOOT_AT = 1.2

export interface GlitchFrame {
  /* How many patches break, 0..1 */
  amount: number
  /* Changes on every step; drives what happens inside the patches */
  seed: number
  /* Changes more slowly; decides where the patches are */
  layoutSeed: number
  /* Share of the patches that show the mesh, 0..1 */
  mesh: number
}

/* The seeds alone, for when something other than a burst (the wake) needs the patches to keep changing */
export function glitchSeedsAt(t: number): Pick<GlitchFrame, 'seed' | 'layoutSeed'> {
  return { seed: Math.floor(t * STEP_HZ) % 997, layoutSeed: Math.floor(t * LAYOUT_HZ) % 997 }
}

const hash = (x: number) => {
  const s = Math.sin(x * 12.9898) * 43758.5453
  return s - Math.floor(s)
}

/* The burst, if any, at time t. Bursts are laid out one per `every` seconds at a random offset inside the
   slot, so the rhythm never settles; roughly a third are big ones that hold longer and show more mesh */
export function glitchAt(t: number, every: number, strength: number, meshStrength: number): GlitchFrame | null {
  if (strength <= 0 || t < 0) return null
  const period = Math.max(0.5, every)
  const slot = Math.floor(t / period)
  for (const n of [slot, slot - 1]) {
    if (n < 0) continue
    const boot = n === 0
    const start = boot ? Math.min(BOOT_AT, period * 0.7) : n * period + hash(n + 0.13) * period * 0.7
    const big = boot || hash(n + 0.51) > 0.62
    const duration = big ? 0.42 + 0.36 * hash(n + 0.27) : 0.1 + 0.18 * hash(n + 0.79)
    const local = t - start
    if (local < 0 || local >= duration) continue

    const step = Math.floor(t * STEP_HZ)
    /* a step now and then drops out mid-burst, so it stutters on and off rather than holding */
    if (local > 1 / STEP_HZ && hash(step * 1.37 + n) < 0.22) return null
    const amount = strength * (big ? 0.7 + 0.3 * hash(step + 3.1) : 0.35 + 0.4 * hash(step + 3.1))
    const mesh = meshStrength * (big ? 0.6 : 0.3)
    const layoutSeed = (Math.floor(t * LAYOUT_HZ) % 997) + hash(n) * 13
    return { amount, seed: (step % 997) + hash(n + 0.4) * 13, layoutSeed, mesh }
  }
  return null
}

/* Needs NOISE and PALETTE included, plus uColors, uColorCount and uColorRate declared */
export const GLITCH_FRAG_BODY = `
uniform sampler2D uScene;
uniform sampler2D uWash;
uniform vec2 uRes;
uniform float uPxScale;
uniform float uTime;
uniform float uAmount;
uniform float uSeed;
uniform float uLayoutSeed;
uniform float uMeshShare;
uniform float uMeshCell;
uniform float uPatchMax;
uniform float uOpacity;
uniform sampler2D uSim;
uniform bool uWakeOn;
uniform float uWakeCell;
uniform float uWakeMesh;
out vec4 outColor;

/* hash21 shows a lattice on integer inputs, which a grid of patches would give away */
float cellHash(vec2 id, float s) {
  return fract(sin(dot(id, vec2(127.1, 311.7)) + s * 17.13) * 43758.5453);
}

/* The simulation under the paint: a triangle mesh draped over the wash's height field, its wireframe in
   matrix green on black. Some frames shade its facets in dark green from the paint's light and dark;
   bare frames show the wireframe alone. */
vec3 meshView(vec2 px, bool bare) {
  vec2 uv = px / uRes;
  float height = texture(uWash, uv).a;
  float cell = uMeshCell * uPxScale;
  vec2 w = px / cell;
  /* lifting each row by the paint's height makes the grid read as a terrain seen from above at an angle */
  w.y += (height - 0.5) * 2.4;

  vec2 id = floor(w);
  vec2 fw = fract(w);
  bool upper = fw.x > fw.y;
  vec2 middle = id + (upper ? vec2(2.0, 1.0) : vec2(1.0, 2.0)) / 3.0;
  /* the warp is gentle enough that stepping back by the same offset in screen space lands near the middle */
  vec3 flat_ = texture(uScene, (px + (middle - w) * cell) / uRes).rgb;
  flat_ = floor(flat_ * 6.0 + 0.5) / 6.0;
  flat_ *= upper ? 0.9 : 1.05;

  /* distances to the three line families in device pixels; worked out directly because derivatives are
     undefined inside the per-patch branch this runs in */
  vec3 e = vec3(w.x, w.y, w.x - w.y);
  vec3 d = abs(fract(e - 0.5) - 0.5) * cell * vec3(1.0, 1.0, 0.7071);
  float wire = 1.0 - clamp(min(min(d.x, d.y), d.z) - 0.35 * uPxScale, 0.0, 1.0);
  vec2 dv = abs(fract(w - 0.5) - 0.5) * cell / uPxScale;
  float node = 1.0 - smoothstep(1.2, 2.4, length(dv));

  vec3 green = vec3(0.0, 0.6, 0.16);
  float light = dot(flat_, vec3(0.299, 0.587, 0.114));
  vec3 col = bare ? vec3(0.01, 0.03, 0.015) : green * (0.05 + 0.3 * light);
  col = mix(col, green * 0.8, min(1.0, wire * 1.2));
  col = mix(col, vec3(0.3, 0.7, 0.4), node * 0.8);
  return col;
}

/* One layer of patches: a grid of cells no bigger than the largest patch, each holding at most one patch
   of its own size and place. Returns the patch's rectangle (lo, size) in xy/zw, or a zero size for none */
vec4 findPatch(vec2 px, float cellPx, vec2 offset, float s, float odds) {
  vec2 q = px + offset;
  vec2 id = floor(q / cellPx);
  if (cellHash(id, s) >= odds) return vec4(0.0);
  vec2 size = cellPx * mix(vec2(0.18), vec2(1.0), vec2(cellHash(id, s + 1.0), cellHash(id, s + 2.0)));
  vec2 lo = id * cellPx + (cellPx - size) * vec2(cellHash(id, s + 3.0), cellHash(id, s + 4.0));
  bool inside = all(greaterThanEqual(q, lo)) && all(lessThan(q, lo + size));
  return inside ? vec4(lo - offset, size) : vec4(0.0);
}

/* One broken patch with rectangle lo/size and identity pid: the mesh, or one of the decoder faults */
/* rgb is the broken picture; a is 1 when it is the mesh, which always shows at full strength */
vec4 fault(vec2 px, vec3 scene, vec2 lo, vec2 size, vec2 pid, float meshShare) {
  vec2 uv = px / uRes;
  float mode = cellHash(pid, uLayoutSeed + 5.0);
  /* the mesh takes its share of patches first; the rest split between the decoder faults */
  float meshRoll = cellHash(pid, uLayoutSeed + 6.0);
  float roll = cellHash(pid, uSeed + 7.0);
  if (meshRoll < meshShare) {
    return vec4(meshView(px, roll < 0.45), 1.0);
  }

  vec2 suv = uv;
  float split = 3.0 * uPxScale / uRes.x;
  if (mode < 0.4) {
    /* torn: thin slices inside the patch slide sideways by different amounts */
    float sliceH = mix(3.0, 16.0, roll) * uPxScale;
    float slice = floor((px.y - lo.y) / sliceH);
    suv.x += (cellHash(vec2(slice, pid.x), uSeed) - 0.5) * 60.0 * uPxScale / uRes.x;
    split *= 2.0;
  } else if (mode < 0.6) {
    /* smeared down from the patch's top edge into streaks */
    suv.y = (lo.y + size.y - 0.5) / uRes.y;
  } else if (mode < 0.82) {
    float blk = mix(6.0, 18.0, roll) * uPxScale;
    suv = (floor((px - lo) / blk) * blk + lo + 0.5 * blk) / uRes;
  }
  vec3 color = vec3(
    texture(uScene, suv + vec2(split, 0.0)).r,
    texture(uScene, suv).g,
    texture(uScene, suv - vec2(split, 0.0)).b
  );
  if (mode >= 0.82) {
    color = mix(color, palette(1.0 - dot(color, vec3(0.333)) + uSeed * 0.1), 0.85);
  }
  return vec4(color * (1.0 - 0.1 * step(0.5, fract(px.y / (3.0 * uPxScale)))), 0.0);
}

void main() {
  vec2 px = gl_FragCoord.xy;
  vec2 uv = px / uRes;
  vec3 scene = texture(uScene, uv).rgb;
  vec3 color = scene;
  float A = uAmount;

  if (A > 0.0) {
    /* two layers on offset grids, so patches can sit anywhere and now and then overlap */
    float cellPx = uPatchMax * uPxScale;
    float odds = A * 0.11;
    vec4 patch_ = findPatch(px, cellPx, vec2(0.0), uLayoutSeed, odds);
    float layer = 0.0;
    if (patch_.z == 0.0) {
      patch_ = findPatch(px, cellPx * 0.83, vec2(0.37, 0.61) * cellPx, uLayoutSeed + 50.0, odds);
      layer = 1.0;
    }
    vec2 chip = floor(px / (vec2(22.0, 7.0) * uPxScale));
    if (patch_.z > 0.0) {
      vec2 pid = floor(patch_.xy / 7.0) + layer * 31.0;
      vec4 broken = fault(px, scene, patch_.xy, patch_.zw, pid, uMeshShare);
      color = mix(scene, broken.rgb, max(uOpacity, broken.a));
    } else if (cellHash(chip, uSeed + 9.0) < A * 0.0015) {
      color = mix(scene, palette(cellHash(chip, uSeed + 11.0)), uOpacity);
    }
  }

  /* Where the wake has pulled the paint aside, the picture underneath is broken all the way through: rows
     of bricks of random width, every one of them faulted, fading back to paint as the wake heals */
  if (uWakeOn) {
    vec4 water = texture(uSim, uv);
    float reveal = smoothstep(0.12, 0.55, water.b + abs(water.r) * 0.6);
    if (reveal > 0.0) {
      float rowH = uWakeCell * 0.5 * uPxScale;
      float row = floor(px.y / rowH);
      float colW = uWakeCell * uPxScale * mix(0.5, 2.0, cellHash(vec2(row, 3.0), uLayoutSeed));
      float shift = cellHash(vec2(row, 5.0), uLayoutSeed) * colW;
      float col = floor((px.x + shift) / colW);
      vec2 lo = vec2(col * colW - shift, row * rowH);
      vec3 broken = fault(px, scene, lo, vec2(colW, rowH), vec2(col, row) + 211.0, uWakeMesh).rgb;
      color = mix(color, broken, reveal);
    }
  }

  outColor = vec4(color, 1.0);
}`
