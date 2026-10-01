import {
  FULLSCREEN_VERT,
  RenderTarget,
  buildProgram,
  createRenderTarget,
  createVisualizerContext,
  destroyRenderTarget,
  hexToRgb,
} from '../../visualizers/visualizerCore/glUtils'

export const PROJECTOR_MAX_SCENES = 8

/* Orange leaks run on this many independent schedules; one more slot carries the red one */
const LEAK_SLOTS = 3
const MAX_LEAKS = LEAK_SLOTS + 1

export interface ProjectorParams {
  /* The warm near-black the room falls off into */
  base: string
  /* The wine-coloured warmth around the lamp, also the colour the blacks are lifted toward */
  baseLight: string
  /* Darkening toward the edges, 0..1 */
  vignette: number
  /* How far the blacks are lifted, the way old stock never reaches true black, 0..1 */
  lift: number
  /* Lamp position as a fraction of the canvas, from the top left */
  lampX: number
  lampY: number
  /* Radius of the lamp's hot core in CSS pixels on a 900px-tall canvas; it scales with the height */
  lampSize: number
  /* Brightness of the lamp */
  lampIntensity: number
  /* The lamp's own colour before the footage tints it */
  lampColor: string
  /* Reach of the lamp's faint outer glow in CSS pixels, scaled like lampSize */
  glowReach: number
  /* How strongly the lamp's halo is broken into slits of light, 0..1 */
  rays: number
  /* How many slits fit around the lamp */
  rayCount: number
  /* How fast the slits turn, in slits per second */
  raySpin: number
  /* Frame-to-frame shimmer of the slits, 0..1 */
  rayShimmer: number
  /* How much drifting haze breaks up the light in the air, 0..1 */
  haze: number
  /* The footage's colour in each scene, in the order they run (1-8) */
  sceneColors: string[]
  /* Seconds of film each scene lasts; scenes travel up with the film and dissolve into each other */
  sceneLength: number
  /* How strongly the footage tints the lamp, 0..1 */
  sceneTint: number
  /* Per-film-frame brightness jitter at 24 fps, 0..0.1; keep it tiny */
  flicker: number
  /* Average speed of the film strip in CSS pixels per second */
  filmSpeed: number
  /* Pull-down clicks per second */
  cadence: number
  /* How much the film surges on each click instead of running smoothly, 0..1 */
  stutter: number
  /* Gate weave: how far the strip wanders in the gate, in CSS pixels */
  weave: number
  /* Average seconds between frame slips; 0 never slips */
  slipEvery: number
  /* How far a slip jumps the film, in CSS pixels */
  slipSize: number
  /* Distance between sprocket holes in CSS pixels */
  holePitch: number
  /* Sprocket holes per frame; the frame height is holePitch times this */
  perfsPerFrame: number
  /* Sprocket hole size in CSS pixels */
  holeWidth: number
  holeHeight: number
  /* Width of the perforated band along each edge in CSS pixels */
  edgeWidth: number
  /* How much light the band's film base lets through, 0..1 */
  edgeDensity: number
  /* Colour of the film base in the band */
  edgeColor: string
  /* Steps per second the perforated edges race through the gate at; each edge keeps its own uneven clock */
  edgeRate: number
  /* Average jump per step, in hole pitches */
  edgeJump: number
  /* How unevenly the jumps vary, 0..1 */
  edgeJitter: number
  /* Motion blur on the holes, 0..1; near the top the holes smear into a striped streak */
  edgeBlur: number
  /* Strength of the fading ghost copies of each hole, 0..1 */
  edgeGhosts: number
  /* Step-to-step brightness change of the perforated band, 0..0.3; keep it gentle */
  edgeFlicker: number
  /* How far each edge wanders sideways per step, in CSS pixels */
  edgeWeave: number
  /* Thickness of the dark line between frames in CSS pixels; each line varies around it */
  frameLine: number
  /* How dark the frame lines print, 0..1 */
  frameLineDarkness: number
  /* Wear from years of use: broken and faded frame lines, nicked holes, frayed and burnt edges, 0..1 */
  wear: number
  /* Brightness of the orange light leaks and burns, 0..1 */
  leaks: number
  /* Colour of the light leaks */
  leakColor: string
  /* Average seconds between leaks on each of their schedules */
  leakEvery: number
  /* Average seconds a leak lasts */
  leakLength: number
  /* Amount of vertical scratches, 0..1 */
  scratches: number
  /* Amount of dust and specks on the film, 0..1 */
  dust: number
  /* Amount of stray hairs, 0..1 */
  hairs: number
  /* Share of frames carrying a cue mark in the top corner, 0..1 */
  cueMarks: number
  /* Colour the red leak leans toward; one is always on its way */
  accentColor: string
  /* Seconds a red leak lasts */
  accentLength: number
  /* Seconds between one red leak fading and the next arriving */
  accentGap: number
  /* Brightness of the red leak, 0..1 */
  accentStrength: number
  /* Share of grid cells holding a dust mote in the air, 0..1 */
  moteDensity: number
  /* Mote radius in CSS pixels */
  moteSize: number
  /* Brightness of a mote caught in the lamp's light */
  moteBrightness: number
  /* How much motes glint on and off as they turn, 0..1 */
  twinkle: number
  /* Global time scale */
  speed: number
  /* Resolution of the lamp and leaks relative to device pixels; the film itself always draws at full resolution */
  resolutionScale: number
  /* Film grain, 0..1 */
  grain: number
}

const NOISE = `
float hash11(float x) {
  x = fract(x * 0.1031);
  x *= x + 33.33;
  x *= x + x;
  return fract(x);
}

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 345.45));
  p += dot(p, p + 34.345);
  return fract(p.x * p.y);
}

float hash31(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.x + p.y) * p.z);
}

float vnoise1(float x) {
  float i = floor(x);
  float f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(hash11(i), hash11(i + 1.0), f);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
`

/* The lamp, the slits of light around it, the haze and the leaks, at reduced resolution since all of it is
   soft. The light is kept in a half-float target where it can be, so the lamp's core keeps its headroom. Alpha
   carries how brightly the air is lit, which the motes in the film pass read */
const LIGHT_FRAG = `#version 300 es
precision highp float;
uniform vec2 uSize;
uniform float uScale;
uniform float uTime;
uniform float uFrame;
uniform float uLevel;
uniform vec3 uBase;
uniform vec3 uBaseLight;
uniform vec3 uLampColor;
uniform vec2 uLamp;
uniform float uLampSize;
uniform float uLampIntensity;
uniform float uGlowReach;
uniform float uRays;
uniform float uRayCount;
uniform float uRaySpin;
uniform float uRayShimmer;
uniform float uHaze;
uniform vec3 uScenes[${PROJECTOR_MAX_SCENES}];
uniform int uSceneCount;
uniform float uSceneSpan;
uniform float uScenePhase;
uniform float uSceneTint;
uniform float uFilmPos;
uniform vec3 uSeeds;
uniform vec4 uLeaks[${MAX_LEAKS}];
uniform vec3 uLeakColors[${MAX_LEAKS}];
uniform float uLeakSeeds[${MAX_LEAKS}];
out vec4 outColor;
${NOISE}
float vnoise3(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = mix(hash31(i), hash31(i + vec3(1.0, 0.0, 0.0)), f.x);
  float b = mix(hash31(i + vec3(0.0, 1.0, 0.0)), hash31(i + vec3(1.0, 1.0, 0.0)), f.x);
  float c = mix(hash31(i + vec3(0.0, 0.0, 1.0)), hash31(i + vec3(1.0, 0.0, 1.0)), f.x);
  float d = mix(hash31(i + vec3(0.0, 1.0, 1.0)), hash31(i + vec3(1.0, 1.0, 1.0)), f.x);
  return mix(mix(a, b, f.y), mix(c, d, f.y), f.z);
}

/* Value noise that repeats every period, so the slits close up seamlessly all the way round the lamp */
float vnoiseP(float x, float period, float seed) {
  float i = floor(x);
  float f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(hash11(mod(i, period) + seed), hash11(mod(i + 1.0, period) + seed), f);
}

/* The slit pattern at angle u (0..1 round the lamp) for one scene: fine slits turning slowly and shimmering
   frame to frame, grouped into broader bright and dark sectors */
float slitsAt(float u, float seed) {
  float n = uRayCount;
  float x = u * n + uTime * uRaySpin;
  float fine = 0.7 * vnoiseP(x, n, seed * 7.13) + 0.3 * vnoiseP(x * 3.0, n * 3.0, seed * 3.7 + 5.0);
  float shimmer = vnoiseP(x * 2.0, n * 2.0, fract(uFrame * 0.618) * 97.0);
  fine = mix(fine, fine * (0.6 + 0.8 * shimmer), uRayShimmer);
  float broad = vnoiseP(u * 5.0 + uTime * 0.01, 5.0, seed * 1.9 + 11.0);
  return smoothstep(0.18, 0.9, fine * (0.5 + 0.9 * broad));
}

vec3 sceneColor(int i) {
  int n = max(uSceneCount, 1);
  return uScenes[((i % n) + n) % n];
}

/* The footage's tint at screen height y: scenes are laid along the film, each holding and then dissolving
   into the next, so the colours travel up with the strip */
vec3 footage(float y) {
  float c = (uFilmPos - y) / uSceneSpan + uScenePhase;
  float i = floor(c);
  vec3 col = mix(sceneColor(int(i)), sceneColor(int(i) + 1), smoothstep(0.4, 1.0, c - i));
  return mix(vec3(1.0), col / max(max(col.r, col.g), max(col.b, 0.05)), uSceneTint);
}

void main() {
  vec2 css = gl_FragCoord.xy / uScale;
  float t = uTime;
  vec2 d = css - uLamp;
  float r = length(d);

  float wide = exp(-r / uGlowReach);
  float room = 0.5 * wide + 0.2 * vnoise(css / 600.0 + vec2(0.01, -0.006) * t);
  vec3 col = mix(uBase, uBaseLight, clamp(room, 0.0, 1.0));

  /* Staring into the lamp: a hot core, and a halo broken into slits radiating toward the viewer */
  float u = atan(d.y, d.x) / 6.28318 + 0.5;
  float slits = slitsAt(u, uSeeds.x);
  if (uSeeds.z > 0.001) {
    slits = mix(slits, slitsAt(u, uSeeds.y), uSeeds.z);
  }
  float haze = 0.65 * vnoise3(vec3(css / 300.0, t * 0.05) + vec3(-0.015, 0.02, 0.0) * t)
    + 0.35 * vnoise(css / 130.0 + vec2(0.03, -0.02) * t);
  float air = mix(1.0, 0.3 + 1.4 * haze, uHaze);
  float core = exp(-r * r / (uLampSize * uLampSize) * 1.4);
  float halo = pow(uLampSize / (r + uLampSize), 1.3) * exp(-r / (2.5 * uGlowReach));
  float rays = halo * mix(1.0, 0.12 + 1.9 * slits, uRays) * air;
  float light = (core * 1.3 + rays * 0.8 + wide * 0.12) * uLampIntensity * uLevel;
  col += light * uLampColor * footage(css.y);

  /* Leaks: soft rounded blobs, each a main lobe with two smaller ones leaning off it, and a paler heart */
  for (int i = 0; i < ${MAX_LEAKS}; i++) {
    vec4 leak = uLeaks[i];
    if (leak.w <= 0.001) continue;
    vec2 q = (css - leak.xy) / leak.z;
    if (dot(q, q) > 6.0) continue;
    float a = uLeakSeeds[i] * 6.2832;
    vec2 o1 = q - 0.5 * vec2(cos(a), sin(a));
    vec2 o2 = q - 0.4 * vec2(cos(a * 2.3 + 2.0), sin(a * 2.3 + 2.0));
    float m = (exp(-dot(q, q) * 1.4) + 0.6 * exp(-dot(o1, o1) * 2.4) + 0.45 * exp(-dot(o2, o2) * 3.0)) / 1.5;
    m = min(m, 1.0) * leak.w;
    vec3 c = mix(uLeakColors[i], vec3(1.0, 0.9, 0.72), smoothstep(0.6, 1.0, m / leak.w) * 0.35);
    col += c * m;
  }

  outColor = vec4(col, clamp(rays * uLampIntensity * 0.45, 0.0, 1.0));
}`

/* The film at full resolution over the upscaled light: sprocket holes along both edges, frame lines, and the
   damage the strip carries (scratches, dust, hairs, cue marks), then motes in the air, grain and the old
   stock's lifted blacks. Everything on the film is placed in film coordinates, so it rides up with the strip */
const FILM_FRAG = `#version 300 es
precision highp float;
uniform sampler2D uLight;
uniform vec2 uRes;
uniform vec2 uSize;
uniform float uPxScale;
uniform float uTime;
uniform float uLevel;
uniform float uFilmPos;
uniform vec2 uWeave;
uniform float uHolePitch;
uniform float uPerfs;
uniform vec2 uHole;
uniform float uEdgeWidth;
uniform float uEdgeDensity;
uniform vec3 uEdgeColor;
uniform float uFrameLine;
uniform float uFrameLineDarkness;
uniform float uLineJitter;
uniform float uWear;
uniform vec4 uEdgeA[2];
uniform vec4 uEdgeB[2];
uniform float uScratches;
uniform float uDust;
uniform float uHairs;
uniform float uCueMarks;
uniform vec3 uLampColor;
uniform vec2 uLamp;
uniform float uLampIntensity;
uniform vec3 uBaseLight;
uniform float uLift;
uniform float uVignette;
uniform float uGrain;
uniform vec2 uGrainOffset;
out vec4 outColor;
${NOISE}
/* Vertical scratches: long ones that sit in a column for a few seconds, and short strokes riding the film */
float scratchesAt(vec2 f, float t) {
  float s = 0.0;
  float bw = 130.0;
  float bin = floor(f.x / bw);
  float clock = t / 7.0 + hash11(bin * 3.1);
  float slot = floor(clock);
  float h = hash21(vec2(bin, slot));
  if (h < 0.35 * uScratches) {
    float x = (bin + 0.15 + 0.7 * fract(h * 57.3)) * bw + 2.5 * sin(f.y * 0.011 + h * 40.0);
    float cover = clamp((0.3 + 0.5 * h / max(0.35 * uScratches, 0.001) - abs(f.x - x)) * uPxScale + 0.5, 0.0, 1.0);
    if (cover > 0.0) {
      float ph = fract(clock);
      float life = smoothstep(0.0, 0.12, ph) * (1.0 - smoothstep(0.8, 1.0, ph));
      s += cover * life * smoothstep(0.25, 0.55, vnoise1(f.y / 60.0 + h * 90.0));
    }
  }
  vec2 cell = vec2(90.0, 260.0);
  vec2 id = floor(f / cell);
  float h2 = hash21(id + 19.1);
  if (h2 < 0.08 * uScratches) {
    vec2 lc = f - id * cell;
    float x = cell.x * (0.2 + 0.6 * fract(h2 * 37.1)) + (lc.y - 0.5 * cell.y) * (fract(h2 * 71.3) - 0.5) * 0.06;
    float cover = clamp((0.45 - abs(lc.x - x)) * uPxScale + 0.5, 0.0, 1.0);
    if (cover > 0.0) {
      float y0 = cell.y * 0.2 * fract(h2 * 53.7);
      float y1 = cell.y * (0.6 + 0.4 * fract(h2 * 91.9));
      s += cover * smoothstep(y0, y0 + 10.0, lc.y) * (1.0 - smoothstep(y1 - 10.0, y1, lc.y)) * 0.8;
    }
  }
  return s;
}

/* How open a column of holes is at band position e while it travels blur px during the exposure: the overlap
   of the exposure window with each hole it sweeps across, so a long sweep smears the holes into stripes */
float holeSweep(float e, float blur, float h) {
  float p = uHolePitch;
  float ly = mod(e, p) - 0.5 * p;
  float open = 0.0;
  for (int k = 0; k < 3; k++) {
    float c = float(k) * p;
    open += max(0.0, min(ly + blur, c + h) - max(ly, c - h));
  }
  return clamp(open / blur, 0.0, 1.0);
}

/* One perforated edge, racing on its own clock. a: position along the band, sideways wander, brightness and
   blur; b: ghost offset and strength, and the step index. Returns the band's light transmission */
vec3 perforations(float edgeDist, float y, vec4 a, vec4 b, float side) {
  float e = y - a.x;
  float p = uHolePitch;
  float index = floor(e / p);
  float hh = hash21(vec2(index, side * 17.0 + 3.0));

  /* holes worn over years of use: a little wider or narrower each, with the odd nicked corner */
  float hw = 0.5 * uHole.x + uWear * (hh - 0.5) * 1.6;
  float h = 0.5 * uHole.y + uWear * (fract(hh * 37.1) - 0.5) * 1.6;
  float lx = edgeDist - 0.5 * uEdgeWidth + a.y;
  float ly = mod(e, p) - 0.5 * p;
  if (fract(hh * 71.3) < 0.2 * uWear) {
    hw += 1.8 * exp(-pow((ly - (fract(hh * 13.7) - 0.5) * 2.0 * h) / 2.5, 2.0));
  }

  /* now and then one hole lands sharp among the smeared ones */
  bool sharp = hash21(vec2(index, b.z + side * 5.0)) < 0.06;
  float blur = sharp ? 0.8 / uPxScale : max(a.w, 0.8 / uPxScale);
  float open = holeSweep(e, blur, h);
  if (!sharp && b.y > 0.0) {
    open += b.y * holeSweep(e + b.x, blur, h) + 0.5 * b.y * holeSweep(e + 2.0 * b.x, blur, h);
  }
  float soft = 0.6 + (sharp ? 0.0 : 0.05 * a.w);
  float across = 1.0 - smoothstep(hw - soft, hw + soft, abs(lx));
  open = min(open, 1.0) * across;

  /* the band itself: its density drifts along the strip, and in the odd stretch the outer margin is frayed
     or burnt away, clear film with a charred rim */
  float density = uEdgeDensity * (1.0 + 0.3 * uWear * (vnoise1(e / 37.0 + side * 9.0) - 0.5));
  float stretch = floor(e / (3.0 * p));
  float hs = hash21(vec2(stretch, side * 11.0 + 1.0));
  float gone = 0.0;
  float charred = 0.0;
  if (hs < 0.08 * uWear) {
    float fe = fract(e / (3.0 * p));
    float depth = uEdgeWidth * (0.15 + 0.3 * fract(hs * 41.0)) * sin(3.1416 * fe) * (0.75 + 0.5 * vnoise1(e / 4.0));
    gone = 1.0 - smoothstep(depth - 0.7, depth + 0.7, edgeDist);
    charred = exp(-abs(edgeDist - depth) / 1.5) * (1.0 - gone);
  }
  vec3 base = uEdgeColor * density * (1.0 - 0.6 * charred);
  vec3 band = mix(base, vec3(2.2), open);
  return mix(band, vec3(1.3), gone) * a.z;
}

void main() {
  vec2 px = gl_FragCoord.xy;
  vec2 uv = px / uRes;
  vec2 css = px / uPxScale;
  float aa = 0.75 / uPxScale;
  float t = uTime;
  vec3 light = texture(uLight, uv).rgb;
  float bright = dot(light, vec3(0.3, 0.59, 0.11));

  vec2 f = vec2(css.x - uWeave.x, css.y - uFilmPos - uWeave.y);
  float frameH = uHolePitch * uPerfs;
  float edgeDist = min(f.x, uSize.x - f.x);
  vec3 add = vec3(0.0);
  float trans = 1.0;

  /* The perforated edges race through the gate on their own clocks, far faster than the picture drifts, so
     they are measured from the screen edge rather than the film's weave */
  bool left = css.x < 0.5 * uSize.x;
  float sideDist = left ? css.x : uSize.x - css.x;
  float band = 1.0 - smoothstep(uEdgeWidth - aa, uEdgeWidth + aa, sideDist);
  vec3 bandTrans = vec3(1.0);
  if (band > 0.0) {
    int s = left ? 0 : 1;
    bandTrans = perforations(sideDist, css.y, uEdgeA[s], uEdgeB[s], float(s));
  }
  float rule = (1.0 - smoothstep(0.0, 1.0 + aa, abs(sideDist - uEdgeWidth))) * 0.35;

  /* Frames: each printed a shade lighter or darker, split by a line that varies in weight and darkness,
     wavers, and has worn away in places after years through the projector */
  float fy = mod(f.y + uLineJitter, frameH);
  float lineDist = min(fy, frameH - fy);
  float kf = floor(f.y / frameH);
  float picture = (1.0 + 0.1 * (hash11(kf * 7.3) - 0.5)) * (0.94 + 0.06 * smoothstep(0.0, 50.0, lineDist));
  if (lineDist < 1.5 * uFrameLine + 3.0) {
    float kl = floor((f.y + uLineJitter) / frameH + 0.5);
    float hl = hash11(kl * 5.17 + 0.3);
    float thick = uFrameLine * (0.5 + 0.9 * hl);
    float offs = fy < 0.5 * frameH ? fy : fy - frameH;
    float d = abs(offs + (vnoise1(f.x / 90.0 + kl * 3.1) - 0.5) * 1.6);
    float core = 1.0 - smoothstep(0.5 * thick - aa - 0.4, 0.5 * thick + aa + 0.4, d);
    float worn = min(1.0, 1.7 * uWear);
    float fade = mix(1.0, smoothstep(0.3, 0.6, vnoise1(f.x / 150.0 + kl * 7.7)), worn);
    float gaps = mix(1.0, smoothstep(0.1, 0.2, vnoise1(f.x / 38.0 + kl * 2.3)), worn);
    float dark = uFrameLineDarkness * (0.55 + 0.9 * fract(hl * 13.7));
    picture *= 1.0 - min(dark, 0.95) * core * fade * gaps;
  }

  float scratch = scratchesAt(f, t);
  add += vec3(1.0, 0.95, 0.85) * scratch * (0.05 + 0.4 * bright);

  /* Dust and specks ride the film and come and go, mostly dark, now and then a bright pinhole */
  {
    vec2 cell = vec2(70.0);
    vec2 id = floor(f / cell);
    float slot = floor(t * 1.5 + fract(id.x * 0.37 + id.y * 0.61) * 7.0);
    float h = hash21(id + slot * 13.1);
    float chance = 0.1 * uDust;
    if (h < chance) {
      /* the one hash also places and sizes the speck, read from its lower digits */
      float k = h / chance;
      vec2 c = (0.2 + 0.6 * fract(vec2(k * 17.3, k * 29.7))) * cell;
      vec2 q = f - id * cell - c;
      float rad = 0.6 + 2.2 * pow(fract(k * 43.1), 3.0);
      if (dot(q, q) < (rad + 2.0) * (rad + 2.0)) {
        float dist = length(q) * (0.8 + 0.5 * vnoise(q * 0.9 + k * 50.0));
        float m = clamp((rad - dist) * uPxScale + 0.5, 0.0, 1.0);
        if (fract(k * 61.7) < 0.7) {
          trans *= 1.0 - 0.8 * m;
        } else {
          add += m * 0.35 * (0.15 + bright);
        }
      }
    }
  }

  /* Now and then a curled hair across a few frames */
  {
    vec2 cell = vec2(420.0);
    vec2 id = floor(f / cell);
    float slot = floor(t / 3.5 + fract(id.x * 0.43 + id.y * 0.29) * 3.0);
    float h = hash21(id + slot * 7.7 + 31.0);
    float chance = 0.25 * uHairs;
    float k = h / max(chance, 0.001);
    vec2 c = (0.25 + 0.5 * fract(vec2(k * 17.3, k * 29.7))) * cell;
    vec2 q = f - id * cell - c;
    if (h < chance && dot(q, q) < 6000.0) {
      float a = fract(k * 43.1) * 6.2832;
      vec2 lq = vec2(cos(a) * q.x + sin(a) * q.y, cos(a) * q.y - sin(a) * q.x);
      float len = 40.0 + 70.0 * fract(k * 71.9);
      float freq = 0.03 + 0.05 * fract(k * 13.7);
      float amp = 6.0 + 12.0 * fract(k * 97.3);
      float curve = amp * sin(lq.x * freq + h * 30.0);
      float slope = amp * freq * cos(lq.x * freq + h * 30.0);
      float dist = abs(lq.y - curve) / sqrt(1.0 + slope * slope);
      float along = 1.0 - smoothstep(0.4 * len, 0.5 * len, abs(lq.x));
      trans *= 1.0 - 0.75 * clamp((0.45 - dist) * uPxScale + 0.5, 0.0, 1.0) * along;
    }
  }

  /* Cue marks: a dot in the top corner of the odd frame */
  if (hash11(kf * 3.7 + 11.0) < 0.1 * uCueMarks) {
    vec2 c = vec2(uSize.x - uEdgeWidth - 70.0, (kf + 1.0) * frameH - 60.0);
    float dist = length(f - c);
    float disc = clamp((15.0 - dist) * uPxScale + 0.5, 0.0, 1.0);
    float ring = exp(-pow((dist - 15.0) / 1.5, 2.0));
    trans *= 1.0 - 0.6 * disc;
    add += ring * 0.2 * (0.15 + bright);
  }

  vec3 film = mix(vec3(picture), bandTrans, band) * trans * (1.0 - rule);
  vec3 col = light * film + add;
  /* The holes look straight into the lamp, so the ones nearest it burn brightest */
  float openLight = max(bandTrans.g - uEdgeDensity, 0.0) / 2.2;
  col += band * openLight * uLampColor * uLampIntensity * uLevel * 0.4 * exp(-length(css - uLamp) / 450.0);

  vec2 vc = uv - 0.5;
  col *= 1.0 - uVignette * dot(vc, vc) * 1.6;
  col += uBaseLight * uLift * (1.0 - clamp(col, 0.0, 1.0));

  col = col / (1.0 + max(col - 1.0, 0.0));
  float lum = dot(col, vec3(0.3, 0.59, 0.11));
  float grain = hash21(floor(css / 1.2) + uGrainOffset) - 0.5;
  col += grain * (uGrain * 0.1 * (0.15 + sqrt(lum)) + 1.0 / 255.0);
  outColor = vec4(col, 1.0);
}`

/* Motes drift in the air between the lamp and the viewer. They get a pass of their own, added over the film
   and clipped to the patch round the lamp where they are lit enough to be seen, which keeps the film pass lean */
const MOTE_FRAG = `#version 300 es
precision highp float;
uniform sampler2D uLight;
uniform vec2 uRes;
uniform float uPxScale;
uniform float uTime;
uniform float uLevel;
uniform vec3 uLampColor;
uniform float uVignette;
uniform float uMoteDensity;
uniform float uMoteSize;
uniform float uMoteBrightness;
uniform float uTwinkle;
out vec4 outColor;
${NOISE}
void main() {
  vec2 px = gl_FragCoord.xy;
  vec2 uv = px / uRes;
  float t = uTime;
  float air = texture(uLight, uv).a;
  vec3 spark = vec3(0.0);
  for (int i = 0; i < 3; i++) {
    if (air < 0.03) break;
    float fi = float(i);
    float cell = (24.0 + 18.0 * fi) * uPxScale;
    vec2 drift = vec2(-3.0 - 2.5 * fi, 2.0 + 1.5 * fi) * t * uPxScale;
    vec2 q = px - drift;
    vec2 id = floor(q / cell);
    float h = hash21(id + fi * 41.7);
    if (h > uMoteDensity) continue;
    vec2 wob = vec2(sin(t * (0.3 + 0.4 * hash21(id + 3.1)) + h * 40.0), cos(t * (0.25 + 0.4 * hash21(id + 5.7)) + h * 23.0));
    vec2 c = (vec2(0.25) + 0.5 * vec2(hash21(id + 1.3), hash21(id + 7.9)) + 0.1 * wob) * cell;
    float rad = max(uMoteSize * (0.5 + 0.8 * hash21(id + 9.3)) * (0.8 + 0.25 * fi) * uPxScale, 0.6);
    float m = clamp(rad + 0.5 - length(q - id * cell - c), 0.0, 1.0);
    if (m <= 0.0) continue;
    float glint = pow(0.5 + 0.5 * sin(t * (0.7 + 1.8 * hash21(id + 2.2)) + h * 60.0), 6.0);
    float tw = 1.0 - uTwinkle + uTwinkle * (0.25 + 1.5 * glint);
    spark += mix(uLampColor, vec3(1.0), 0.5) * m * air * tw * uMoteBrightness;
  }
  vec2 vc = uv - 0.5;
  outColor = vec4(spark * uLevel * (1.0 - uVignette * dot(vc, vc) * 1.6), 1.0);
}`

const LIGHT_UNIFORMS = [
  'uSize',
  'uScale',
  'uTime',
  'uFrame',
  'uLevel',
  'uBase',
  'uBaseLight',
  'uLampColor',
  'uLamp',
  'uLampSize',
  'uLampIntensity',
  'uGlowReach',
  'uRays',
  'uRayCount',
  'uRaySpin',
  'uRayShimmer',
  'uHaze',
  'uScenes',
  'uSceneCount',
  'uSceneSpan',
  'uScenePhase',
  'uSceneTint',
  'uFilmPos',
  'uSeeds',
  'uLeaks',
  'uLeakColors',
  'uLeakSeeds',
]

const FILM_UNIFORMS = [
  'uLight',
  'uRes',
  'uSize',
  'uPxScale',
  'uTime',
  'uLevel',
  'uFilmPos',
  'uWeave',
  'uHolePitch',
  'uPerfs',
  'uHole',
  'uEdgeWidth',
  'uEdgeDensity',
  'uEdgeColor',
  'uFrameLine',
  'uFrameLineDarkness',
  'uLineJitter',
  'uWear',
  'uEdgeA',
  'uEdgeB',
  'uScratches',
  'uDust',
  'uHairs',
  'uCueMarks',
  'uLampColor',
  'uLamp',
  'uLampIntensity',
  'uBaseLight',
  'uLift',
  'uVignette',
  'uGrain',
  'uGrainOffset',
]

const MOTE_UNIFORMS = [
  'uLight',
  'uRes',
  'uPxScale',
  'uTime',
  'uLevel',
  'uLampColor',
  'uVignette',
  'uMoteDensity',
  'uMoteSize',
  'uMoteBrightness',
  'uTwinkle',
]

function hash(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453
  return x - Math.floor(x)
}

function smooth(x: number): number {
  const c = Math.min(1, Math.max(0, x))
  return c * c * (3 - 2 * c)
}

/* How far the film has run by this time, in CSS pixels. It is pulled through in clicks, surging a little on
   each one, and now and then slips a short way in the gate */
function filmPosAt(time: number, params: ProjectorParams): number {
  const rate = Math.max(0.5, params.cadence)
  const ticks = time * rate
  const k = Math.floor(ticks)
  const fr = ticks - k
  const stutter = Math.min(1, Math.max(0, params.stutter))
  const eased = fr - (stutter * Math.sin(2 * Math.PI * fr)) / (2 * Math.PI)
  let pos = (params.filmSpeed * (k + eased)) / rate

  const every = params.slipEvery
  if (every > 0) {
    const j0 = Math.floor(time / every)
    const slipAt = (j: number) => (j + 0.6 + (hash(j * 5 + 3) - 0.5) * 0.4) * every
    const slip = (j: number) => (j < 0 ? 0 : smooth((time - slipAt(j)) / 0.12))
    pos += params.slipSize * (Math.max(0, j0 - 1) + slip(j0 - 1) + slip(j0))
  }
  return pos
}

/* One perforated edge's state now. Each edge steps on its own uneven clock, jumping a varying distance each time;
   the jumps are built so their running total needs no loop (a steady advance plus the difference of two
   hashes), and every step also draws its own blur, ghosting, brightness and sideways wander */
function edgeAt(time: number, params: ProjectorParams, side: number): { a: number[], b: number[] } {
  const pitch = Math.max(4, params.holePitch)
  const rate = Math.max(0.5, params.edgeRate) * (side === 0 ? 0.93 : 1.07)
  const seed = 900 + side * 4000
  const u = time * rate + side * 0.37
  let k = Math.floor(u)
  const offset = (i: number) => 0.35 * (hash(seed + i * 1.37) - 0.5)
  if (u < k + offset(k)) k -= 1
  const jump = Math.max(0, params.edgeJump)
  const swing = Math.min(1, Math.max(0, params.edgeJitter)) * jump
  const g = (i: number) => hash(seed * 3 + i * 2.71)
  const lastJump = pitch * (jump + swing * (g(k) - g(k - 1)))
  const pos = (pitch * (jump * k + swing * (g(k) - g(0)))) % (pitch * 1024)

  const h1 = hash(seed + k * 5.1 + 1)
  const h2 = hash(seed + k * 5.1 + 2)
  const h3 = hash(seed + k * 5.1 + 3)
  const h4 = hash(seed + k * 5.1 + 4)
  const blur = Math.min(1.8 * pitch, Math.abs(lastJump) * params.edgeBlur * (0.15 + 1.2 * h1 * h1))
  const flicker = Math.min(0.3, Math.max(0, params.edgeFlicker))
  return {
    a: [pos, params.edgeWeave * (h2 - 0.5) * 2, 1 + flicker * (h3 - 0.5) * 2, blur],
    b: [Math.abs(lastJump) * (0.2 + 0.25 * h4), params.edgeGhosts * (0.3 + 0.7 * h2), k % 4096, 0],
  }
}

type Leak = { x: number, y: number, radius: number, amount: number, color: [number, number, number], seed: number }

/* Where a leak sits: most bleed in near a side edge, the rest anywhere across the middle */
function leakPlace(seed: number, w: number, h: number): { x: number, y: number } {
  const a = hash(seed + 2)
  const b = hash(seed + 5)
  const x = a < 0.7 ? (b < 0.5 ? 0.02 + 0.18 * hash(seed + 7) : 0.8 + 0.18 * hash(seed + 7)) : 0.25 + 0.5 * hash(seed + 7)
  return { x: x * w, y: (0.12 + 0.7 * hash(seed + 11)) * h }
}

/* Two passes. The lamp, slits, haze and leaks are soft by design, so they are computed at reduced resolution
   into a texture; the film (holes, frame lines, damage) is drawn over it at full resolution so it stays crisp.
   The film's motion, the leak schedules and the flicker are worked out here and arrive as uniforms. */
export class ProjectorRenderer {
  private readonly gl: WebGL2RenderingContext
  private readonly lightProg: WebGLProgram
  private readonly filmProg: WebGLProgram
  private readonly moteProg: WebGLProgram
  private readonly lightLoc: Record<string, WebGLUniformLocation | null> = {}
  private readonly filmLoc: Record<string, WebGLUniformLocation | null> = {}
  private readonly moteLoc: Record<string, WebGLUniformLocation | null> = {}
  private readonly halfFloat: boolean
  private readonly sceneBuf = new Float32Array(PROJECTOR_MAX_SCENES * 3)
  private readonly leakBuf = new Float32Array(MAX_LEAKS * 4)
  private readonly leakColorBuf = new Float32Array(MAX_LEAKS * 3)
  private readonly leakSeedBuf = new Float32Array(MAX_LEAKS)
  private light: RenderTarget | null = null
  private lightW = 0
  private lightH = 0
  private lightScale = 0
  private w = 0
  private h = 0
  private pxScale = 1

  constructor(canvas: HTMLCanvasElement) {
    const gl = createVisualizerContext(canvas)
    this.gl = gl
    this.halfFloat = gl.getExtension('EXT_color_buffer_float') !== null
    this.lightProg = buildProgram(gl, FULLSCREEN_VERT, LIGHT_FRAG)
    this.filmProg = buildProgram(gl, FULLSCREEN_VERT, FILM_FRAG)
    this.moteProg = buildProgram(gl, FULLSCREEN_VERT, MOTE_FRAG)
    for (const name of LIGHT_UNIFORMS) this.lightLoc[name] = gl.getUniformLocation(this.lightProg, name)
    for (const name of FILM_UNIFORMS) this.filmLoc[name] = gl.getUniformLocation(this.filmProg, name)
    for (const name of MOTE_UNIFORMS) this.moteLoc[name] = gl.getUniformLocation(this.moteProg, name)
  }

  // Backing store size, and how many backing pixels make up one CSS pixel
  resize(w: number, h: number, pxScale: number): void {
    this.w = w
    this.h = h
    this.pxScale = pxScale
    this.gl.canvas.width = w
    this.gl.canvas.height = h
    this.lightScale = 0
  }

  private ensureLight(scale: number): void {
    if (this.light && scale === this.lightScale) return
    destroyRenderTarget(this.gl, this.light)
    this.lightScale = scale
    this.lightW = Math.max(1, Math.round(this.w * scale))
    this.lightH = Math.max(1, Math.round(this.h * scale))
    this.light = createRenderTarget(this.gl, this.lightW, this.lightH, this.halfFloat)
  }

  /* The leaks live now: a few orange ones on their own schedules, then the red one, which always has another on
     its way. Each blooms quickly, fades slowly and rides up with the film */
  private leaksAt(time: number, params: ProjectorParams, cssW: number, cssH: number): Leak[] {
    const leaks: Leak[] = []
    const scale = Math.min(1.6, Math.max(0.6, cssH / 900))
    const orange = hexToRgb(params.leakColor)
    const amber = hexToRgb('#ffb347')
    const every = Math.max(1, params.leakEvery)
    for (let j = 0; j < LEAK_SLOTS; j++) {
      const period = every * (1 + 0.31 * j)
      const local = time + period * (0.35 + 0.23 * j)
      const k = Math.floor(local / period)
      const seed = j * 101 + k * 7
      const length = Math.min(period * 0.9, Math.max(0.3, params.leakLength) * (0.7 + 0.6 * hash(seed)))
      const start = k * period + hash(seed + 1) * (period - length)
      const tau = local - start
      if (tau < 0 || tau > length) continue
      const mixAmber = hash(seed + 3)
      leaks.push({
        ...this.risen(leakPlace(seed, cssW, cssH), time, tau, params),
        radius: (120 + 160 * hash(seed + 4)) * scale,
        amount: params.leaks * (0.6 + 0.4 * hash(seed + 6)) * smooth(tau / 0.25) * smooth((length - tau) / (length * 0.55)),
        color: [0, 1, 2].map((c) => orange[c] + (amber[c] - orange[c]) * mixAmber) as [number, number, number],
        seed: hash(seed + 8),
      })
    }

    const length = Math.max(0.5, params.accentLength)
    const period = length + Math.max(0, params.accentGap)
    const local = time - 0.4
    if (local >= 0) {
      const k = Math.floor(local / period)
      const tau = local - k * period
      if (tau <= length) {
        const fade = Math.min(0.5, length / 4)
        const seed = 5000 + k * 13
        leaks.push({
          ...this.risen(leakPlace(seed, cssW, cssH), time, tau, params),
          radius: (130 + 70 * hash(seed + 4)) * scale,
          amount: params.accentStrength * smooth(tau / fade) * smooth((length - tau) / fade),
          color: hexToRgb(params.accentColor),
          seed: hash(seed + 8),
        })
      }
    }
    return leaks
  }

  // A spot on the film placed when its leak began, carried up by however far the film has run since
  private risen(at: { x: number, y: number }, time: number, age: number, params: ProjectorParams): { x: number, y: number } {
    return { x: at.x, y: at.y + filmPosAt(time, params) - filmPosAt(time - age, params) }
  }

  /* How far from the lamp, in CSS pixels, the air can be lit brightly enough to show a mote: the light pass's
     alpha at its brightest, stepped outward until it drops under the motes' threshold */
  private moteReach(params: ProjectorParams, grow: number): number {
    const size = Math.max(1, params.lampSize) * grow
    const glow = Math.max(1, params.glowReach) * grow
    const peak = 3.4 * 0.45 * Math.max(0, params.lampIntensity)
    for (let r = 0; r < 4000; r += 20) {
      if (peak * Math.pow(size / (r + size), 1.3) * Math.exp(-r / (2.5 * glow)) < 0.03) return r + 20
    }
    return 4000
  }

  render(timeSec: number, params: ProjectorParams): void {
    const { gl, pxScale } = this
    if (this.w === 0 || this.h === 0) return

    const lightScale = Math.min(1, Math.max(0.1, params.resolutionScale))
    this.ensureLight(lightScale)
    const light = this.light as RenderTarget

    const cssW = this.w / pxScale
    const cssH = this.h / pxScale
    const time = timeSec * params.speed
    const frameH = Math.max(4, params.holePitch) * Math.max(1, Math.round(params.perfsPerFrame))
    /* Film coordinates are wrapped after a few hundred frames so they never grow past float precision */
    const run = filmPosAt(time, params)
    const pos = run % (frameH * 256)
    const frameIndex = Math.floor(time * 24)
    const frameSeed = frameIndex % 4096

    const flicker = Math.min(0.1, Math.max(0, params.flicker))
    const level = 1 + flicker * (1.4 * (hash(frameIndex) - 0.5) + 0.3 * Math.sin(time * 2.3))
    const wv = params.weave
    const weaveX = wv * (0.6 * Math.sin(time * 2.1) + 0.4 * Math.sin(time * 5.3 + 1) + 0.5 * (hash(frameIndex + 0.5) - 0.5))
    const weaveY = wv * 0.7 * (0.6 * Math.sin(time * 1.7 + 2) + 0.4 * Math.sin(time * 4.1) + 0.5 * (hash(frameIndex + 0.7) - 0.5))

    /* The lamp and leaks are sized for a 900px-tall hero and grow or shrink with it, within limits */
    const grow = Math.min(1.6, Math.max(0.6, cssH / 900))
    const lampX = params.lampX * cssW
    const lampY = (1 - params.lampY) * cssH
    /* The first dissolve reaches the lamp about four seconds in, inside the opening */
    const span = Math.max(1, params.sceneLength) * Math.max(1, params.filmSpeed)
    const phase = 0.4 - (4 * params.filmSpeed - lampY) / span
    const atLamp = (pos - lampY) / span + phase
    const sceneIndex = Math.floor(atLamp)
    const sceneBlend = smooth((atLamp - sceneIndex - 0.4) / 0.6)

    const count = Math.max(1, Math.min(PROJECTOR_MAX_SCENES, params.sceneColors.length))
    this.sceneBuf.fill(0)
    params.sceneColors.slice(0, count).forEach((hex, i) => this.sceneBuf.set(hexToRgb(hex), i * 3))

    const leaks = this.leaksAt(time, params, cssW, cssH)
    this.leakBuf.fill(0)
    this.leakColorBuf.fill(0)
    this.leakSeedBuf.fill(0)
    leaks.slice(0, MAX_LEAKS).forEach((leak, i) => {
      this.leakBuf.set([leak.x, leak.y, leak.radius, leak.amount], i * 4)
      this.leakColorBuf.set(leak.color, i * 3)
      this.leakSeedBuf[i] = leak.seed
    })

    const lampColor = hexToRgb(params.lampColor)
    const baseLight = hexToRgb(params.baseLight)

    /* lamp, slits and leaks */
    const ll = this.lightLoc
    gl.bindFramebuffer(gl.FRAMEBUFFER, light.fbo)
    gl.viewport(0, 0, this.lightW, this.lightH)
    gl.useProgram(this.lightProg)
    gl.uniform2f(ll.uSize, cssW, cssH)
    gl.uniform1f(ll.uScale, (this.lightW / this.w) * pxScale)
    gl.uniform1f(ll.uTime, time)
    gl.uniform1f(ll.uFrame, frameSeed)
    gl.uniform1f(ll.uLevel, level)
    gl.uniform3fv(ll.uBase, hexToRgb(params.base))
    gl.uniform3fv(ll.uBaseLight, baseLight)
    gl.uniform3fv(ll.uLampColor, lampColor)
    gl.uniform2f(ll.uLamp, lampX, lampY)
    gl.uniform1f(ll.uLampSize, Math.max(1, params.lampSize) * grow)
    gl.uniform1f(ll.uLampIntensity, params.lampIntensity)
    gl.uniform1f(ll.uGlowReach, Math.max(1, params.glowReach) * grow)
    gl.uniform1f(ll.uRays, params.rays)
    gl.uniform1f(ll.uRayCount, Math.max(1, Math.round(params.rayCount)))
    gl.uniform1f(ll.uRaySpin, params.raySpin)
    gl.uniform1f(ll.uRayShimmer, params.rayShimmer)
    gl.uniform1f(ll.uHaze, params.haze)
    gl.uniform3fv(ll.uScenes, this.sceneBuf)
    gl.uniform1i(ll.uSceneCount, count)
    gl.uniform1f(ll.uSceneSpan, span)
    gl.uniform1f(ll.uScenePhase, phase)
    gl.uniform1f(ll.uSceneTint, params.sceneTint)
    gl.uniform1f(ll.uFilmPos, pos)
    gl.uniform3f(ll.uSeeds, sceneIndex, sceneIndex + 1, sceneBlend)
    gl.uniform4fv(ll.uLeaks, this.leakBuf)
    gl.uniform3fv(ll.uLeakColors, this.leakColorBuf)
    gl.uniform1fv(ll.uLeakSeeds, this.leakSeedBuf)
    gl.drawArrays(gl.TRIANGLES, 0, 3)

    /* the film over the upscaled light */
    const fl = this.filmLoc
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.viewport(0, 0, this.w, this.h)
    gl.useProgram(this.filmProg)
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, light.tex)
    gl.uniform1i(fl.uLight, 0)
    gl.uniform2f(fl.uRes, this.w, this.h)
    gl.uniform2f(fl.uSize, cssW, cssH)
    gl.uniform1f(fl.uPxScale, pxScale)
    gl.uniform1f(fl.uTime, time)
    gl.uniform1f(fl.uLevel, level)
    gl.uniform1f(fl.uFilmPos, pos)
    gl.uniform2f(fl.uWeave, weaveX, weaveY)
    gl.uniform1f(fl.uHolePitch, Math.max(4, params.holePitch))
    gl.uniform1f(fl.uPerfs, Math.max(1, Math.round(params.perfsPerFrame)))
    gl.uniform2f(fl.uHole, params.holeWidth, params.holeHeight)
    gl.uniform1f(fl.uEdgeWidth, params.edgeWidth)
    gl.uniform1f(fl.uEdgeDensity, params.edgeDensity)
    gl.uniform3fv(fl.uEdgeColor, hexToRgb(params.edgeColor))
    gl.uniform1f(fl.uFrameLine, params.frameLine)
    gl.uniform1f(fl.uFrameLineDarkness, params.frameLineDarkness)
    gl.uniform1f(fl.uLineJitter, params.weave * 1.2 * (hash(frameIndex + 0.3) - 0.5))
    gl.uniform1f(fl.uWear, params.wear)
    const leftEdge = edgeAt(time, params, 0)
    const rightEdge = edgeAt(time, params, 1)
    gl.uniform4fv(fl.uEdgeA, [...leftEdge.a, ...rightEdge.a])
    gl.uniform4fv(fl.uEdgeB, [...leftEdge.b, ...rightEdge.b])
    gl.uniform1f(fl.uScratches, params.scratches)
    gl.uniform1f(fl.uDust, params.dust)
    gl.uniform1f(fl.uHairs, params.hairs)
    gl.uniform1f(fl.uCueMarks, params.cueMarks)
    gl.uniform3fv(fl.uLampColor, lampColor)
    gl.uniform2f(fl.uLamp, lampX, lampY)
    gl.uniform1f(fl.uLampIntensity, params.lampIntensity)
    gl.uniform3fv(fl.uBaseLight, baseLight)
    gl.uniform1f(fl.uLift, params.lift)
    gl.uniform1f(fl.uVignette, params.vignette)
    gl.uniform1f(fl.uGrain, params.grain)
    gl.uniform2f(fl.uGrainOffset, hash(frameSeed) * 500, hash(frameSeed + 1.7) * 500)
    gl.drawArrays(gl.TRIANGLES, 0, 3)

    /* motes, added over the film within the lamp's reach */
    const reach = this.moteReach(params, grow) * pxScale
    if (params.moteDensity > 0 && reach > 0) {
      const ml = this.moteLoc
      const x0 = Math.max(0, Math.floor(lampX * pxScale - reach))
      const y0 = Math.max(0, Math.floor(lampY * pxScale - reach))
      const x1 = Math.min(this.w, Math.ceil(lampX * pxScale + reach))
      const y1 = Math.min(this.h, Math.ceil(lampY * pxScale + reach))
      if (x1 > x0 && y1 > y0) {
        gl.enable(gl.SCISSOR_TEST)
        gl.scissor(x0, y0, x1 - x0, y1 - y0)
        gl.enable(gl.BLEND)
        gl.blendFunc(gl.ONE, gl.ONE)
        gl.useProgram(this.moteProg)
        gl.uniform1i(ml.uLight, 0)
        gl.uniform2f(ml.uRes, this.w, this.h)
        gl.uniform1f(ml.uPxScale, pxScale)
        gl.uniform1f(ml.uTime, time)
        gl.uniform1f(ml.uLevel, level)
        gl.uniform3fv(ml.uLampColor, lampColor)
        gl.uniform1f(ml.uVignette, params.vignette)
        gl.uniform1f(ml.uMoteDensity, params.moteDensity)
        gl.uniform1f(ml.uMoteSize, params.moteSize)
        gl.uniform1f(ml.uMoteBrightness, params.moteBrightness)
        gl.uniform1f(ml.uTwinkle, params.twinkle)
        gl.drawArrays(gl.TRIANGLES, 0, 3)
        gl.disable(gl.BLEND)
        gl.disable(gl.SCISSOR_TEST)
      }
    }
  }

  dispose(): void {
    destroyRenderTarget(this.gl, this.light)
    this.gl.deleteProgram(this.lightProg)
    this.gl.deleteProgram(this.filmProg)
    this.gl.deleteProgram(this.moteProg)
  }
}
