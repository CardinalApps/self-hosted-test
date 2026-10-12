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

/* Burns on screen at once, the still preview's composed set included */
const MAX_BURNS = 10

/* Burn kinds, in the order the shader tells them apart */
const HOLE = 0
const RING = 1
const MARK = 2
const BANDS = 3

export interface ProjectorParams {
  /* The warm near-black the room falls off into */
  base: string
  /* The amber-brown warmth around the lamp, also the colour the blacks are lifted toward */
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
  /* The lamp's own colour at its core, before the footage tints it */
  lampColor: string
  /* The colour the lamp's halo and slits fall off into away from the core */
  glowColor: string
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
  /* Holds a composed set of every kind of burn still on screen, for judging shapes and placement */
  burnPreview: boolean
  /* Burns per second */
  burnRate: number
  /* Average seconds a burn stays on screen; each lasts between 0.6 and 1.4 times this */
  burnLength: number
  /* How fast a burn streaks up with the film, in CSS pixels per second; 0 holds it in place */
  burnTravel: number
  /* Chance a burn echoes, flashing again one to three times a few notches higher as if escaping upward, 0..1 */
  burnEcho: number
  /* Frame-to-frame flicker of a burn's brightness, 0..1 */
  burnFlicker: number
  /* Peak strength of a burn, 0..1 */
  burnIntensity: number
  /* Size of the burns, 1 for the default */
  burnSize: number
  /* How often each kind of burn turns up relative to the others */
  burnHoles: number
  burnRings: number
  burnMarks: number
  burnBands: number
  /* The orange of the burns' glow and of the darker band */
  burnColor: string
  /* The cream of the out-of-focus marks and the lighter band */
  burnCream: string
  /* Amount of vertical scratches, 0..1 */
  scratches: number
  /* Amount of dust and specks on the film, 0..1 */
  dust: number
  /* Amount of stray hairs, 0..1 */
  hairs: number
  /* Share of frames carrying a cue mark in the top corner, 0..1 */
  cueMarks: number
  /* Colour one burn at a time leans toward in its fringe or band */
  accentColor: string
  /* Seconds between red burns */
  accentEvery: number
  /* How far the red burn leans toward the accent colour, 0..1 */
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
  /* Resolution of the lamp and haze relative to device pixels; the film itself always draws at full resolution */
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

/* The lamp, the slits of light around it and the haze, at reduced resolution since all of it is soft. The
   light is kept in a half-float target where it can be, so the lamp's core keeps its headroom. Alpha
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
uniform vec3 uGlowColor;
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
  vec3 tone = mix(uLampColor, uGlowColor, smoothstep(0.4, 4.0, r / uLampSize));
  col += light * tone * footage(css.y);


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
uniform vec4 uBurnA[${MAX_BURNS}];
uniform vec4 uBurnB[${MAX_BURNS}];
uniform vec3 uBurnC[${MAX_BURNS}];
uniform int uBurnCount;
uniform vec3 uBurnGlow;
uniform vec3 uBurnCream;
out vec4 outColor;
${NOISE}
/* Grainy, mottled variation for the soft edges of the burns */
float mottle(vec2 p, float seed) {
  return 0.55 * vnoise(p / 9.0 + seed * 50.0) + 0.45 * vnoise(p / 2.5 + seed * 70.0);
}

/* A burnt-out hole: one lobed, slightly melting shape of blown-out light, mottled a little, with a thin redder
   fringe and a dark charred line round its edge; no separate heart inside it */
vec3 burnHole(vec3 col, vec2 q, float size, float amount, float seed, vec3 fringe) {
  float s = seed * 6.2832;
  float ang = atan(q.y, q.x);
  float lobes = 0.13 * sin(3.0 * ang + s) + 0.06 * sin(5.0 * ang + s * 2.1) + 0.05 * sin(2.0 * ang - s * 1.3);
  float r = size * (1.0 + lobes) * (1.0 + 0.2 * max(0.0, -sin(ang)) * (0.6 + 0.4 * sin(3.0 * ang + s)));
  float d = (length(q) - r) / size + (mottle(q, seed) - 0.5) * 0.12;
  float fill = (1.0 - smoothstep(-0.06, 0.02, d)) * (0.88 + 0.12 * mottle(q * 1.7, seed + 0.3));
  float edge = exp(-pow((d - 0.03) / 0.05, 2.0));
  float charred = exp(-pow((d - 0.1) / 0.035, 2.0));
  col += mix(uBurnCream, uBurnGlow, 0.3) * fill * amount * 1.4;
  col = mix(col, fringe, edge * amount * 0.8);
  return col * (1.0 - charred * amount * 0.7);
}

/* A circle or oval: a faint translucent tint inside a thin, ragged, broken burnt outline, sometimes only a
   crescent of it */
vec3 burnRing(vec3 col, vec2 q, float size, float amount, float seed, vec3 tint) {
  float s = seed * 6.2832;
  q.x /= 0.75 + 0.5 * fract(seed * 7.3);
  float ang = atan(q.y, q.x);
  float d = length(q) - size + 3.0 * (vnoise1(ang * size / 25.0 + seed * 9.0) - 0.5);
  float w = 0.6 + 1.2 * vnoise1(ang * size / 10.0 + seed * 30.0);
  float line = exp(-pow(d / w, 2.0));
  float arc = fract(seed * 13.0) < 0.4 ? 1.0 : smoothstep(-0.1, 0.6, cos(ang - s));
  float broken = smoothstep(0.15, 0.35, vnoise1(ang * size / 22.0 + seed * 40.0));
  float inside = (1.0 - smoothstep(-6.0, 1.0, d)) * (0.6 + 0.8 * mottle(q, seed));
  float rim = exp(-pow((d + 5.0) / 5.0, 2.0)) * (0.5 + 0.5 * arc);
  col += tint * (inside * 0.06 + rim * 0.14) * amount;
  return col * (1.0 - line * arc * broken * amount * 0.7);
}

/* Out-of-focus marks, all soft and mottled: a straight vertical streak, a squiggle, a cluster of blobs, a
   ragged brush stroke, or a pair of soft drips */
vec3 burnMark(vec3 col, vec2 q, float size, float amount, float seed) {
  float kind = floor(fract(seed * 7.0) * 5.0);
  float m = 0.0;
  if (kind < 1.0) {
    float len = size * 4.0;
    m = exp(-pow(q.x / 4.5, 2.0)) * (1.0 - smoothstep(0.3 * len, 0.5 * len, abs(q.y)));
  } else if (kind < 2.0) {
    float k1 = 1.0 / (size * 0.35);
    float k2 = 1.0 / (size * 0.13);
    float x = size * 0.3 * sin(q.y * k1 + seed * 20.0) + size * 0.1 * sin(q.y * k2 + seed * 7.0);
    float slope = size * 0.3 * k1 * cos(q.y * k1 + seed * 20.0) + size * 0.1 * k2 * cos(q.y * k2 + seed * 7.0);
    float dist = abs(q.x - x) / sqrt(1.0 + slope * slope);
    m = exp(-pow(dist / 5.0, 2.0)) * (1.0 - smoothstep(0.9 * size, 1.2 * size, abs(q.y)));
  } else if (kind < 3.0) {
    for (int i = 0; i < 4; i++) {
      float fi = float(i);
      vec2 o = (vec2(fract(seed * (13.1 + fi * 7.7)), fract(seed * (29.3 + fi * 5.3))) - 0.5) * 1.6 * size;
      float r = size * (0.12 + 0.18 * fract(seed * (41.0 + fi * 3.1)));
      m = max(m, exp(-dot(q - o, q - o) / (r * r)));
    }
  } else if (kind < 4.0) {
    float len = size * 4.0;
    float tilt = (fract(seed * 17.0) - 0.5) * 0.25;
    vec2 b = vec2(q.x, q.y - q.x * tilt);
    float halfW = size * (0.18 + 0.08 * vnoise1(b.x / 7.0 + seed * 11.0)) + 4.0 * (vnoise1(b.x / 3.0 + seed * 5.0) - 0.5);
    float bristles = 0.55 + 0.45 * vnoise(vec2(b.x / 30.0, b.y / 2.2) + seed * 20.0);
    m = (1.0 - smoothstep(halfW - 3.0, halfW + 3.0, abs(b.y))) * bristles
      * (1.0 - smoothstep(0.3 * len, 0.5 * len, abs(b.x + 0.15 * len * (fract(seed * 3.0) - 0.5))));
  } else {
    for (int i = 0; i < 2; i++) {
      float fi = float(i);
      vec2 o = vec2((fi - 0.5) * size * 0.7, 0.0);
      vec2 d = q - o;
      d.y = d.y > 0.0 ? d.y * 0.6 : d.y * 1.4;
      float r = size * (0.25 + 0.12 * fract(seed * (23.0 + fi * 9.0)));
      m = max(m, exp(-dot(d, d) / (r * r)));
    }
  }
  m *= 0.65 + 0.5 * mottle(q, seed);
  vec3 tint = mix(uBurnCream, uBurnGlow, 0.2 + 0.35 * fract(seed * 19.0));
  return mix(col, tint * 1.2 + 0.3 * col, clamp(m, 0.0, 1.0) * amount);
}

/* Two translucent bands reaching the full height, as if two strips overlapped in the gate for a moment: a
   light cream one and a darker orange one, a midpoint tone where they cross, ragged mottled edges, specks and
   rounded burnt shadows riding inside them */
vec3 burnBands(vec3 col, vec2 q, float width, float amount, float seed, vec3 deep) {
  float y = q.y;
  float wide2 = width * 0.85;
  float off = width * 0.55;
  float r1 = 10.0 * (vnoise1(y / 22.0 + seed * 10.0) - 0.5) + 4.0 * (vnoise1(y / 5.0 + seed * 3.0) - 0.5);
  float r2 = 10.0 * (vnoise1(y / 25.0 + seed * 17.0) - 0.5) + 4.0 * (vnoise1(y / 6.0 + seed * 8.0) - 0.5);
  float a1 = smoothstep(-2.0, 10.0, 0.5 * width - abs(q.x + r1));
  float a2 = smoothstep(-2.0, 10.0, 0.5 * wide2 - abs(q.x - off + r2));
  float cover = max(a1, a2);
  if (cover <= 0.0) return col;
  vec3 tint = (a1 * mix(uBurnCream, uBurnGlow, 0.15) + a2 * deep) / max(a1 + a2, 0.001);
  cover *= 0.86 + 0.2 * (0.6 * vnoise(q / 26.0 + seed * 50.0) + 0.4 * vnoise(q / 9.3 + seed * 70.0));

  float dark = 0.0;
  vec2 cell = vec2(18.0);
  vec2 id = floor(q / cell);
  float h = hash21(id + seed * 31.0);
  if (h < 0.1) {
    vec2 c = (0.25 + 0.5 * fract(vec2(h * 17.3, h * 29.7) * 10.0)) * cell;
    float rad = 0.8 + 1.6 * fract(h * 53.0);
    dark = max(dark, clamp((rad - length(q - id * cell - c)) + 0.5, 0.0, 1.0));
  }
  for (int i = 0; i < 2; i++) {
    float fi = float(i);
    vec2 c = vec2(off * (0.2 + 0.8 * fract(seed * (11.0 + fi * 3.0))), (fract(seed * (7.0 + fi * 13.0)) - 0.5) * 900.0);
    vec2 bh = vec2(width * 0.32, width * 0.18);
    vec2 bq = abs(q - c) - bh + 10.0;
    float bd = length(max(bq, 0.0)) + min(max(bq.x, bq.y), 0.0) - 10.0;
    dark = max(dark, 0.7 * (1.0 - smoothstep(-4.0, 4.0, bd + 5.0 * (vnoise1(q.x / 9.0 + q.y / 11.0 + fi * 3.0) - 0.5))));
  }
  col = mix(col, tint * 1.35 + 0.3 * col, cover * amount * 0.8);
  return col * (1.0 - dark * cover * amount * 0.55);
}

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

  /* Burns. a: position, size and strength; b: kind, seed and how far the burn is smeared vertically by the
     film's speed; c: its fringe or band colour. Each is skipped outright away from its own neighbourhood */
  for (int i = 0; i < ${MAX_BURNS}; i++) {
    if (i >= uBurnCount) break;
    vec4 a = uBurnA[i];
    vec4 b = uBurnB[i];
    vec2 q = css - a.xy;
    q.y /= b.z;
    if (b.x > 2.5) {
      if (abs(q.x - 0.35 * a.z) < 1.3 * a.z) {
        col = burnBands(col, vec2(q.x, css.y - a.y), a.z, a.w, b.y, uBurnC[i]);
      }
    } else if (dot(q, q) < 7.0 * a.z * a.z) {
      if (b.x < 0.5) {
        col = burnHole(col, q, a.z, a.w, b.y, uBurnC[i]);
      } else if (b.x < 1.5) {
        col = burnRing(col, q, a.z, a.w, b.y, uBurnC[i]);
      } else {
        col = burnMark(col, q, a.z, a.w, b.y);
      }
    }
  }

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
  'uGlowColor',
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
  'uBurnA',
  'uBurnB',
  'uBurnC',
  'uBurnCount',
  'uBurnGlow',
  'uBurnCream',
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

type Burn = { kind: number, x: number, y: number, size: number, amount: number, seed: number, stretch: number, color: [number, number, number] }

/* The still preview: one of every kind, placed where they would typically turn up, mostly right of the title
   card and clear of the lamp's core, with the bands reaching the full height. Positions are fractions of the
   canvas from the top left */
/* A mark's seed also picks its kind (streak, squiggle, blobs, brush stroke, drips), so these are chosen one per kind */
const PREVIEW: { kind: number, x: number, y: number, size: number, seed: number, accent?: boolean }[] = [
  { kind: BANDS, x: 0.855, y: 0, size: 0.07, seed: 0.31 },
  { kind: HOLE, x: 0.625, y: 0.2, size: 34, seed: 0.17 },
  { kind: HOLE, x: 0.69, y: 0.8, size: 22, seed: 0.62, accent: true },
  { kind: RING, x: 0.6, y: 0.68, size: 58, seed: 0.04 },
  { kind: RING, x: 0.79, y: 0.12, size: 46, seed: 0.83 },
  { kind: MARK, x: 0.575, y: 0.36, size: 45, seed: 0.0143 },
  { kind: MARK, x: 0.665, y: 0.57, size: 40, seed: 0.0429 },
  { kind: MARK, x: 0.615, y: 0.46, size: 40, seed: 0.0714 },
  { kind: MARK, x: 0.7, y: 0.06, size: 40, seed: 0.1 },
  { kind: MARK, x: 0.79, y: 0.92, size: 36, seed: 0.1286 },
]

/* Where a burn turns up: mostly right of the title card, sometimes anywhere */
function burnX(seed: number): number {
  return hash(seed + 2) < 0.8 ? 0.56 + 0.4 * hash(seed + 3) : 0.04 + 0.9 * hash(seed + 3)
}

/* Three passes. The lamp, slits and haze are soft by design, so they are computed at reduced resolution into a
   texture; the film (holes, frame lines, damage, burns) is drawn over it at full resolution so it stays crisp,
   and the motes are added last near the lamp. The film's motion, the burn schedule and the flicker are worked
   out here and arrive as uniforms. */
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
  private readonly burnABuf = new Float32Array(MAX_BURNS * 4)
  private readonly burnBBuf = new Float32Array(MAX_BURNS * 4)
  private readonly burnCBuf = new Float32Array(MAX_BURNS * 3)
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

  /* The burns on screen now. Each flashes in place for a few film frames: a quick onset, a flicker, gone. With
     burnTravel above zero they streak upward with the film instead. Kinds are drawn by their mix weights; on its own schedule one
     burn every few seconds leans red, never two at once */
  private burnsAt(time: number, params: ProjectorParams, cssW: number, cssH: number, grow: number): Burn[] {
    const burns: Burn[] = []
    const orange = hexToRgb(params.burnColor)
    const accent = hexToRgb(params.accentColor)
    const red = [0, 1, 2].map((c) => orange[c] + (accent[c] - orange[c]) * params.accentStrength) as [number, number, number]
    const size = Math.max(0.1, params.burnSize) * grow
    const sizeOf = (kind: number, h: number) => {
      if (kind === BANDS) return Math.min(160, (60 + 50 * h) * size)
      if (kind === RING) return (35 + 40 * h) * size
      if (kind === MARK) return (22 + 22 * h) * size
      return (14 + 20 * h) * size
    }

    if (params.burnPreview) {
      for (const b of PREVIEW) {
        burns.push({
          kind: b.kind,
          x: b.x * cssW,
          y: (1 - b.y) * cssH,
          size: b.kind === BANDS ? Math.min(160, b.size * cssW) : b.size * size,
          amount: params.burnIntensity,
          seed: b.seed,
          stretch: 1,
          color: b.accent ? red : orange,
        })
      }
      return burns
    }

    const weights = [params.burnHoles, params.burnRings, params.burnMarks, params.burnBands].map((w) => Math.max(0, w))
    const total = weights.reduce((sum, w) => sum + w, 0)
    const kindOf = (h: number) => {
      let pick = h * total
      for (let kind = 0; kind < weights.length; kind++) {
        pick -= weights[kind]
        if (pick < 0) return kind
      }
      return HOLE
    }
    const frame = Math.floor(time * 24)
    const travel = Math.max(0, params.burnTravel)
    const add = (kind: number, seed: number, tau: number, length: number, color: [number, number, number], at?: number) => {
      const onset = Math.min(0.08, length * 0.3)
      const flicker = 1 - Math.min(1, params.burnFlicker) * 0.6 * hash(frame * 3.1 + seed)
      const s = sizeOf(kind, hash(seed + 4))
      /* in one 1/48 s exposure the film runs this far, which smears the burn into a streak */
      const smear = travel / 48
      burns.push({
        kind,
        x: (kind === BANDS ? 0.55 + 0.35 * hash(seed + 3) : burnX(seed)) * cssW,
        y: (at ?? (0.05 + 0.65 * hash(seed + 5)) * cssH) + travel * tau,
        size: s,
        amount: params.burnIntensity * smooth(tau / onset) * smooth((length - tau) / (length * 0.5)) * flicker / Math.sqrt(1 + smear / s),
        seed: hash(seed + 6),
        stretch: kind === BANDS ? 1 : 1 + smear / s,
        color,
      })
    }

    const rate = Math.max(0, params.burnRate)
    const length = Math.max(0.05, params.burnLength)
    /* Some burns echo: the moment one goes, the same burn flashes again a few notches (tenths of the height) higher,
       up to three times, so it seems to escape upward faster than the eye can follow */
    const echo = Math.min(1, Math.max(0, params.burnEcho))
    if (rate > 0 && total > 0) {
      const first = Math.floor((time - 8 * length) * rate) - 1
      for (let k = first; k <= Math.floor(time * rate) && burns.length < MAX_BURNS - 1; k++) {
        const kind = kindOf(hash(k * 1.3 + 0.7))
        let start = (k + 0.7 * hash(k * 1.3)) / rate
        let life = length * (0.6 + 0.8 * hash(k * 1.3 + 0.4))
        const hops = kind === BANDS || hash(k * 1.3 + 0.9) >= echo ? 0 : 1 + Math.floor(3 * hash(k * 1.3 + 1.1))
        /* A hop that would leave the top is dropped, so a burn that starts high may not get to echo at all */
        let y = (0.05 + 0.65 * hash(k * 11.7 + 5)) * cssH
        for (let hop = 0; hop <= hops && y > cssH * 0.06; hop++) {
          const tau = time - start
          if (tau >= 0 && tau <= life) add(kind, k * 11.7, tau, life, orange, y)
          start += life
          life = length * (0.6 + 0.8 * hash(k * 1.3 + 2.0 + hop))
          y -= cssH * 0.1 * (1 + Math.floor(3 * hash(k * 1.3 + 3.0 + hop)))
        }
      }
    }

    const every = Math.max(0.5, params.accentEvery)
    const j = Math.floor(time / every)
    const start = (j + 0.25 + 0.3 * hash(j * 2.9)) * every
    const life = length * 1.3
    const tau = time - start
    if (tau >= 0 && tau <= life) add(hash(j * 2.9 + 0.5) < 0.6 ? HOLE : RING, 7000 + j * 5.3, tau, life, red)
    return burns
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

    /* The lamp and burns are sized for a 900px-tall hero and grow or shrink with it, within limits */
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

    const burns = this.burnsAt(time, params, cssW, cssH, grow).slice(0, MAX_BURNS)
    this.burnABuf.fill(0)
    this.burnBBuf.fill(0)
    this.burnCBuf.fill(0)
    burns.forEach((burn, i) => {
      this.burnABuf.set([burn.x, burn.y, burn.size, burn.amount], i * 4)
      this.burnBBuf.set([burn.kind, burn.seed, burn.stretch, 0], i * 4)
      this.burnCBuf.set(burn.color, i * 3)
    })

    const lampColor = hexToRgb(params.lampColor)
    const baseLight = hexToRgb(params.baseLight)

    /* lamp, slits and haze */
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
    gl.uniform3fv(ll.uGlowColor, hexToRgb(params.glowColor))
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
    gl.uniform4fv(fl.uBurnA, this.burnABuf)
    gl.uniform4fv(fl.uBurnB, this.burnBBuf)
    gl.uniform3fv(fl.uBurnC, this.burnCBuf)
    gl.uniform1i(fl.uBurnCount, burns.length)
    gl.uniform3fv(fl.uBurnGlow, hexToRgb(params.burnColor))
    gl.uniform3fv(fl.uBurnCream, hexToRgb(params.burnCream))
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
