import {
  FULLSCREEN_VERT,
  RenderTarget,
  buildProgram,
  createRenderTarget,
  createVisualizerContext,
  destroyRenderTarget,
  hexToRgb,
} from '../../visualizers/visualizerCore/glUtils'

export interface SunsetParams {
  /* Sky, from the top down to the horizon */
  skyTop: string
  skyMid: string
  skyLow: string
  /* The haze glowing along the horizon */
  horizon: string
  /* The sun, top to bottom */
  sunTop: string
  sunBottom: string
  /* The ground and its glowing grid */
  ground: string
  grid: string
  /* The fainter grid across the sky */
  skyGrid: string
  mountain: string
  /* The neon line along the ridges */
  ridge: string
  road: string
  /* The road's edge lines and centre dashes */
  roadLine: string
  palm: string
  /* The mixtape: its shell, its label and the two stripes across the label */
  tapeShell: string
  tapeLabel: string
  tapeStripe: string
  tapeStripe2: string
  /* Where the road meets the horizon, as fractions of the width and height */
  vanishX: number
  horizonY: number
  /* Sun radius as a fraction of the height */
  sunSize: number
  /* How far the sun has set behind the horizon, 0..1 */
  sunSet: number
  /* Gaps cut across the sun's lower half */
  sunStripes: number
  /* Spacing of the ground grid, in road widths */
  gridSize: number
  /* How strongly the grid shows in the sky, 0..1 */
  skyGridAmount: number
  /* How far right of the vanishing point the road runs */
  roadOffset: number
  roadWidth: number
  /* Peak height of the mountains, as a fraction of the height */
  mountainHeight: number
  /* Size of the palm trees */
  palmSize: number
  /* How much the palm crowns sway */
  palmSway: number
  /* Where on the road the mixtape walks, -1 (near edge) to 1 (far edge) */
  tapeLane: number
  /* How far down the road it walks */
  tapeDistance: number
  /* Its height, legs included, in eye heights */
  tapeSize: number
  /* Frames of its walk a second; four frames make two steps */
  walkRate: number
  /* How fast the world rolls past it, in eye heights a second */
  travelSpeed: number
  stars: number
  /* Size of one drawn pixel, in CSS pixels; higher is more retro */
  pixelSize: number
  /* Colour steps per channel; fewer is more banded */
  colorLevels: number
  /* Ordered dither across the colour steps, 0..1 */
  dither: number
  scanlines: number
}

/* The scene, drawn at a low resolution so every drawn pixel is a crisp block once scaled up. It is all worked out
   per pixel: a sky with a grid on it, a striped sun, mountains along the horizon, a ground grid and a road running
   to the vanishing point, palm trees along the street and a walking mixtape. Colours are stepped and dithered, like
   arcade hardware drew them */
const SCENE_FRAG = `#version 300 es
precision highp float;
uniform vec2 uRes;
uniform vec3 uSkyTop;
uniform vec3 uSkyMid;
uniform vec3 uSkyLow;
uniform vec3 uHorizon;
uniform vec3 uSunTop;
uniform vec3 uSunBottom;
uniform vec3 uGround;
uniform vec3 uGrid;
uniform vec3 uSkyGrid;
uniform vec3 uMountain;
uniform vec3 uRidge;
uniform vec3 uRoad;
uniform vec3 uRoadLine;
uniform vec3 uPalm;
uniform vec3 uTapeShell;
uniform vec3 uTapeLabel;
uniform vec3 uTapeStripe;
uniform vec3 uTapeStripe2;
uniform vec2 uTapeAt;
uniform float uArtPx;
uniform float uTapeZ;
uniform float uTapeShow;
uniform vec3 uWalk;
uniform float uTravelled;
uniform vec4 uTwinkle;
uniform float uPalmSway;
uniform vec2 uVanish;
uniform float uSunSize;
uniform float uSunSet;
uniform float uSunStripes;
uniform float uGridSize;
uniform float uSkyGridAmount;
uniform float uRoadOffset;
uniform float uRoadWidth;
uniform float uMountainHeight;
uniform float uPalmSize;
uniform float uStars;
uniform float uLevels;
uniform float uDither;
uniform float uTime;
out vec4 outColor;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 345.45));
  p += dot(p, p + 34.345);
  return fract(p.x * p.y);
}

float hashStar(vec2 p) {
  return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
}

float vnoise(float x) {
  float i = floor(x);
  float f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(hash21(vec2(i, 1.7)), hash21(vec2(i + 1.0, 1.7)), f);
}

float bayer4(vec2 p) {
  ivec2 q = ivec2(mod(p, 4.0));
  int m[16] = int[16](0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5);
  return (float(m[q.y * 4 + q.x]) + 0.5) / 16.0;
}

/* Grid lines one drawn pixel wide at any angle, measured in screen space; where the lines crowd closer than a few
   pixels they fade out, so the far grid melts into the haze instead of breaking into moire */
float gridLine(vec2 cell) {
  vec2 w = fwidth(cell);
  vec2 f = abs(fract(cell + 0.5) - 0.5);
  vec2 l = (1.0 - clamp(f / max(w, 1e-5) - 0.25, 0.0, 1.0)) * (1.0 - smoothstep(0.1, 0.28, w));
  return max(l.x, l.y);
}

float gridGlow(vec2 cell) {
  vec2 w = fwidth(cell);
  vec2 f = abs(fract(cell + 0.5) - 0.5) / max(w, 1e-5);
  vec2 l = exp(-f / 2.5) * (1.0 - smoothstep(0.1, 0.28, w));
  return max(l.x, l.y) * 0.35;
}

float segDist(vec2 p, vec2 a, vec2 b, out float t) {
  vec2 ab = b - a;
  t = clamp(dot(p - a, ab) / dot(ab, ab), 0.0, 1.0);
  return length(p - a - ab * t);
}

/* A palm tree in its own units (trunk base at the origin, about 4 tall), as the classic retro silhouette: a bent
   trunk ringed along its edge, a cluster of coconuts, and a crown of clean, flat blades, each tapering to a sharp
   point. The blades burst up and out of the crown at a spread of angles and only their tips dip; a tuft stands almost
   straight up on top. Sway leans the top of the trunk and carries the whole crown with it, the wind pressing
   the blades on one side down and lifting the other. Returns 1 inside the silhouette */
float palm(vec2 q, float seed, float sway) {
  float H = 4.0;
  float bend = 0.5 + 0.5 * seed + sway;
  float v = clamp(q.y / H, 0.0, 1.0);
  float trunkX = bend * v * v;
  float trunkW = mix(0.15, 0.08, v) * (fract(q.y * 4.2) < 0.7 ? 1.0 : 0.82);
  if (q.y >= 0.0 && q.y <= H && abs(q.x - trunkX) < trunkW) return 1.0;

  vec2 crown = vec2(bend, H);
  vec2 rel = q - crown;
  if (length(rel - vec2(-0.1, -0.14)) < 0.12 || length(rel - vec2(0.1, -0.17)) < 0.12 || length(rel - vec2(0.0, -0.05)) < 0.12) {
    return 1.0;
  }
  if (dot(rel, rel) > 5.5) return 0.0;

  for (int i = 0; i < 12; i++) {
    float fi = float(i);
    /* Eight blades fan out to the sides and four short ones stand up in the middle */
    bool upright = i >= 8;
    float a = upright ? mix(1.2, 1.95, (fi - 8.0) / 3.0) : mix(0.25, 2.89, fi / 7.0);
    a += 0.08 * sin(fi * 2.7 + seed * 6.0);
    vec2 dir = vec2(cos(a), sin(a));
    float side = abs(dir.x);
    float len = upright ? 1.25 + 0.15 * sin(fi * 3.1 + seed) : 1.25 + 0.45 * side + 0.1 * sin(fi * 1.9 + seed * 5.0);
    float arch = upright ? 0.2 : 0.7;
    float droop = (upright ? 0.15 : 0.12 + 0.36 * side) + sway * dir.x * 1.6;
    float maxW = upright ? 0.13 : 0.17;

    vec2 prev = crown;
    for (int k = 1; k <= 6; k++) {
      float tk = float(k) / 6.0;
      vec2 cur = crown + len * vec2(dir.x * tk, dir.y * tk + arch * tk - (arch + droop) * tk * tk);
      vec2 e = cur - prev;
      float t = clamp(dot(q - prev, e) / dot(e, e), 0.0, 1.0);
      float along = (float(k - 1) + t) / 6.0;
      /* Widest a third of the way out, narrowing to a sharp point */
      float w = maxW * smoothstep(0.0, 0.3, along) * pow(1.0 - along, 0.9) * 1.6;
      if (length(q - prev - e * t) < w + 0.012) return 1.0;
      prev = cur;
    }
  }
  return 0.0;
}

const vec3 INK = vec3(0.045, 0.02, 0.07);
const vec3 HUB = vec3(0.91, 0.9, 0.95);
const vec3 SPOOL = vec3(0.3, 0.18, 0.13);
const vec3 SMOKE = vec3(0.1, 0.07, 0.14);
const vec3 WHITE = vec3(0.97, 0.96, 0.99);
const vec3 LIMB = vec3(0.86, 0.83, 0.92);

// The cassette's shell, in art pixels relative to its bottom left: 40 wide and 27 tall, with its corners knocked off
bool inShell(int x, int y) {
  if (x < -20 || x > 19 || y < 0 || y > 26) return false;
  return !((x == -20 || x == 19) && (y == 0 || y == 26));
}

// The letter B, four pixels wide and five tall
bool glyphB(int x, int y) {
  if (x < 0 || x > 3 || y < 0 || y > 4) return false;
  if (x == 0) return true;
  if (y == 0 || y == 2 || y == 4) return x < 3;
  return x == 3;
}

/* The back of the cassette, at art pixel (x, y) of its shell: a cream B-side label with two stripes, a scribbled
   title, and a band across the middle with two toothed hubs turning either side of a smoked window full of tape; a
   lighter trapezoid along the bottom, and screws at the corners */
vec3 cassetteShell(int x, int y, float spin) {
  bool edge = !inShell(x - 1, y) || !inShell(x + 1, y) || !inShell(x, y - 1) || !inShell(x, y + 1);
  if (edge) return INK;
  if ((x == -18 || x == 17) && (y == 2 || y == 25)) return vec3(0.62, 0.58, 0.68);
  if (y == 25) return uTapeShell * 1.35;

  /* The band is a smoked window onto the tape: a full spool and an emptier one wound round two small white hubs */
  if (y >= 12 && y <= 19 && x >= -14 && x <= 13) {
    if (x == -14 || x == 13 || y == 12 || y == 19) return uTapeShell * 0.7;
    vec2 c = vec2(float(x) + 0.5, float(y) + 0.5);
    for (int i = 0; i < 2; i++) {
      vec2 d = c - vec2(i == 0 ? -7.0 : 7.0, 16.0);
      float r = length(d);
      if (r < 1.7) return r < 0.75 ? INK : HUB * 0.8;
      /* A splice mark on each spool sweeps round as the reels turn */
      if (r < (i == 0 ? 5.6 : 3.8)) {
        float a = fract(atan(d.y, d.x) / 6.2831853 + spin * (i == 0 ? 0.7 : 1.0));
        return SPOOL * (a < 0.08 ? 0.55 : (fract(r * 0.7) < 0.5 ? 1.0 : 0.85));
      }
    }
    return SMOKE;
  }

  if (x >= -17 && x <= 16 && y >= 9 && y <= 24) {
    if (y <= 10) return uTapeStripe;
    if (y == 11) return uTapeStripe2;
    if (glyphB(x + 15, y - 20)) return uTapeShell;
    int wave = (x / 2) % 2 == 0 ? 0 : 1;
    if (x >= -9 && x <= 13 && y == 22 + wave) return uTapeShell;
    return uTapeLabel;
  }

  if (y >= 1 && y <= 6) {
    int hw = 15 - (y - 1) * 4 / 5;
    if (x >= -hw && x < hw) {
      if ((x == -9 || x == -8 || x == 7 || x == 8) && (y == 3 || y == 4)) return INK;
      if ((x == -1 || x == 0) && y == 3) return INK;
      return uTapeShell * 1.4;
    }
  }
  return uTapeShell;
}

/* The mixtape walking away from us, at art pixel (x, y) above the point between its feet. Four frames make two steps:
   feet together, the left foot up with the body risen a pixel, together again, then the right. Arms swing against the
   legs. Returns alpha 0 where there is nothing */
vec4 mixtape(int x, int y, int frame, float spin) {
  int lift = frame == 1 || frame == 3 ? 1 : 0;
  int body = 11 + lift;
  if (inShell(x, y - body)) return vec4(cassetteShell(x, y - body, spin), 1.0);

  for (int leg = 0; leg < 2; leg++) {
    int lx = leg == 0 ? -8 : 5;
    int up = (leg == 0 && frame == 1) || (leg == 1 && frame == 3) ? 2 : 0;
    if (x >= lx - 1 && x <= lx + 2 && y >= up && y <= up + 2) {
      if (y == up) return vec4(INK, 1.0);
      if (y == up + 1 && x == lx + 2) return vec4(uTapeStripe2, 1.0);
      return vec4(WHITE, 1.0);
    }
    if (x >= lx && x <= lx + 1 && y > up + 2 && y < body) return vec4(LIMB, 1.0);
  }

  for (int arm = 0; arm < 2; arm++) {
    float side = arm == 0 ? -1.0 : 1.0;
    int ax = arm == 0 ? -x - 1 : x;
    int swing = (arm == 0 && frame == 3) || (arm == 1 && frame == 1) ? 1 : ((arm == 0 && frame == 1) || (arm == 1 && frame == 3) ? -1 : 0);
    int sy = body + 13;
    if ((ax == 20 && (y == sy || y == sy - 1)) || (ax == 21 && (y == sy - 1 || y == sy - 2)) || (ax == 22 && (y == sy - 2 || y == sy - 3))) {
      return vec4(LIMB, 1.0);
    }
    int gy = sy - 4 + swing;
    if (ax >= 22 && ax <= 24 && y >= gy && y <= gy + 2) {
      bool rim = ax == 22 || ax == 24 || y == gy || y == gy + 2;
      return vec4(rim && (ax == 24 || y == gy) ? INK : WHITE, 1.0);
    }
  }
  return vec4(0.0);
}

void main() {
  vec2 px = gl_FragCoord.xy;
  float aspect = uRes.x / uRes.y;
  vec2 s = vec2(px.x / uRes.y, px.y / uRes.y);
  float vx = uVanish.x * aspect;
  float hy = 1.0 - uVanish.y;
  float H = uRes.y;
  float travelled = uTravelled;

  /* The mixtape walks on the spot while the world rolls past it; where it stands, how big its art pixels are, its walk
     frame and its hop are all worked out on the CPU, which also hit-tests clicks against the same numbers */
  float tapeZ = uTapeZ;
  vec2 ground = floor((s - uTapeAt) / uArtPx);
  vec2 art = ground - vec2(0.0, uWalk.z);
  int frame = int(uWalk.x);
  float spin = uWalk.y;

  vec3 col;
  if (s.y >= hy) {
    /* Sky: deep violet at the top, through magenta into peach at the horizon, with a few stars up high */
    float u = clamp((s.y - hy) / (1.0 - hy), 0.0, 1.0);
    col = u > 0.45 ? mix(uSkyMid, uSkyTop, smoothstep(0.45, 1.0, u)) : mix(uSkyLow, uSkyMid, smoothstep(0.0, 0.45, u));
    col = mix(col, uHorizon, exp(-u * 9.0) * 0.8);
    if (hashStar(floor(px)) > 1.0 - 0.004 * uStars && u > 0.35) {
      col = mix(col, vec3(1.0, 0.92, 1.0), 0.5 + 0.5 * hashStar(floor(px) + 3.1));
    }

    /* The sky grid: a ceiling plane mirroring the ground and rolling past with it, fading toward the horizon and up */
    float dyc = s.y - hy;
    float zc = 1.4 / max(dyc, 1e-4);
    float wx = (s.x - vx) * zc;
    float g = uGridSize * uRoadWidth;
    float line = gridLine(vec2(wx, zc + travelled * 1.4) / g);
    col = mix(col, uSkyGrid, line * uSkyGridAmount * smoothstep(0.0, 0.08, dyc) * (1.0 - smoothstep(0.25, 0.5, dyc)));

    /* The sun, partly set, with gaps cut across its lower half that widen toward the horizon */
    float R = uSunSize;
    vec2 sc = vec2(vx, hy + R * (1.0 - uSunSet));
    vec2 d = s - sc;
    float r = length(d);
    col += mix(uSunBottom, uSunTop, 0.5) * 0.35 * exp(-max(r - R, 0.0) * 9.0);
    if (r < R) {
      float t = clamp((sc.y + R - s.y) / (2.0 * R), 0.0, 1.0);
      vec3 sun = mix(uSunTop, uSunBottom, smoothstep(0.1, 0.95, t));
      float below = (sc.y - s.y) / R;
      float k = below * uSunStripes;
      float gap = below > 0.05 && fract(k) < 0.12 + 0.45 * below ? 1.0 : 0.0;
      col = mix(sun, col, gap);
    }

    /* Mountains on either side, low around the sun, with a neon line along the ridge */
    float m = uMountainHeight * (0.6 * vnoise(s.x * 9.0) + 0.3 * vnoise(s.x * 23.0 + 4.0) + 0.1 * vnoise(s.x * 61.0))
      * smoothstep(0.03, 0.35, abs(s.x - vx));
    float top = hy + m;
    if (s.y < top) {
      col = mix(uMountain * 0.6, uMountain, (s.y - hy) / max(m, 1e-4));
      if ((top - s.y) * H < 1.0) col = uRidge;
    }
  } else {
    /* Ground: a plane seen from just above it, gridded in glowing lines that converge on the vanishing point and roll
       toward the viewer */
    float dy = hy - s.y;
    float z = 1.0 / dy;
    float wz = z + travelled;
    float wx = (s.x - vx) * z;
    float g = uGridSize * uRoadWidth;
    float line = gridLine(vec2(wx, wz) / g);
    float glow = gridGlow(vec2(wx, wz) / g);
    col = mix(uGround, uHorizon * 0.5, exp(-dy * 14.0) * 0.6);
    col = mix(col, uGrid, max(line, glow));

    /* The road, running right of the vanishing point out to the bottom right, with edge lines and centre dashes */
    float rx = wx - uRoadOffset;
    if (abs(rx) < uRoadWidth) {
      col = mix(uRoad, uHorizon * 0.4, exp(-dy * 18.0) * 0.5);
      float edge = (uRoadWidth - abs(rx)) * H / z;
      if (edge < 1.2 + 0.05 * H / z && g * H / z > 1.0) col = uRoadLine;
      if (abs(rx) * H / z < 1.0 + 0.05 * H / z && fract(wz / (g * 1.5)) < 0.5 && g * H * dy * dy > 2.0) {
        col = uRoadLine;
      }
    }

    /* The mixtape's shadow, a flat oval round its feet that tightens as it rises on each step */
    float shrink = (frame == 1 || frame == 3 ? 0.85 : 1.0) / (1.0 + uWalk.z * 0.08);
    vec2 sh = (ground + vec2(0.5, 0.5)) / vec2(17.0 * shrink, 2.6 * shrink);
    if (uTapeShow > 0.9 && dot(sh, sh) < 1.0) col *= 0.45;
    col = mix(col, uHorizon, exp(-dy * 28.0) * 0.75);
  }

  /* Palm trees along the far side of the road, rolling past and coming round again far down the street, where the
     haze hides them as they reappear. Each crown sways as one piece, stepping between three poses like an arcade
     sprite */
  float palmDepth = 1e9;
  for (int i = 0; i < 6; i++) {
    float fi = float(i);
    float seed = fract(fi * 0.618 + 0.2);
    float z = 1.6 + mod(fi * 7.5 + 3.0 - travelled, 45.0);
    float worldX = uRoadOffset + uRoadWidth + 0.7 + 0.5 * seed;
    vec2 base = vec2(vx + worldX / z, hy - 1.0 / z);
    vec2 q = (s - base) * z / uPalmSize;
    int pose = int(mod(floor(uTime * 2.4 + seed * 7.0), 4.0));
    float sway = uPalmSway * (pose == 0 ? -1.0 : (pose == 2 ? 1.0 : 0.0));
    if (q.y > -0.1 && q.y < 6.8 && abs(q.x) < 4.0 && palm(q, seed, sway) > 0.5 && z < palmDepth) {
      palmDepth = z;
      col = mix(uPalm, uHorizon * 0.25, smoothstep(8.0, 30.0, z) * 0.35);
      col = mix(col, uHorizon, smoothstep(34.0, 46.0, z));
    }
  }

  if (uTapeShow > 0.25 && (tapeZ < palmDepth || uTapeShow < 0.9)) {
    vec4 tape = mixtape(int(art.x), int(art.y), frame, spin);
    if (tape.a > 0.5) col = tape.rgb;
  }

  /* The twinkle as it vanishes over the horizon: a pixel star that pops open and shut, flipping between a plus and a
     cross as it goes */
  if (uTwinkle.w > 0.5) {
    vec2 d = floor((s - uTwinkle.xy) * H + 0.5);
    float pop = sin(3.14159 * clamp(uTwinkle.z / 0.9, 0.0, 1.0));
    float r = floor(2.0 + 14.0 * pop);
    vec2 q = mod(floor(uTwinkle.z * 12.0), 2.0) > 0.5 ? vec2(d.x + d.y, d.x - d.y) * 0.7071 : d;
    float diamond = abs(d.x) + abs(d.y);
    if ((abs(q.x) < 0.75 && abs(q.y) <= r) || (abs(q.y) < 0.75 && abs(q.x) <= r) || diamond <= r * 0.3) {
      col = vec3(1.0, 0.97, 0.99);
    } else if (diamond <= r * 0.6) {
      col = mix(col, uTapeStripe2, 0.6 * pop);
    }
  }

  float levels = max(2.0, uLevels);
  col = floor(col * levels + mix(0.5, bayer4(px), uDither)) / levels;
  outColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`

/* Scales the low resolution scene up with hard pixel edges, with a faint scanline across each drawn row */
const PRESENT_FRAG = `#version 300 es
precision highp float;
uniform sampler2D uScene;
uniform vec2 uRes;
uniform vec2 uSceneRes;
uniform float uScanlines;
out vec4 outColor;

void main() {
  vec2 uv = gl_FragCoord.xy / uRes;
  vec3 col = texture(uScene, uv).rgb;
  float row = fract(uv.y * uSceneRes.y);
  col *= 1.0 - uScanlines * smoothstep(0.55, 1.0, row) * 0.5;
  outColor = vec4(col, 1.0);
}
`

const SCENE_UNIFORMS = [
  'uRes',
  'uSkyTop',
  'uSkyMid',
  'uSkyLow',
  'uHorizon',
  'uSunTop',
  'uSunBottom',
  'uGround',
  'uGrid',
  'uSkyGrid',
  'uMountain',
  'uRidge',
  'uRoad',
  'uRoadLine',
  'uPalm',
  'uTapeShell',
  'uTapeLabel',
  'uTapeStripe',
  'uTapeStripe2',
  'uTapeAt',
  'uArtPx',
  'uTapeZ',
  'uTapeShow',
  'uWalk',
  'uTravelled',
  'uTwinkle',
  'uPalmSway',
  'uVanish',
  'uSunSize',
  'uSunSet',
  'uSunStripes',
  'uGridSize',
  'uSkyGridAmount',
  'uRoadOffset',
  'uRoadWidth',
  'uMountainHeight',
  'uPalmSize',
  'uStars',
  'uLevels',
  'uDither',
  'uTime',
]
const PRESENT_UNIFORMS = ['uScene', 'uRes', 'uSceneRes', 'uScanlines']

const COLOR_UNIFORMS: [string, keyof SunsetParams][] = [
  ['uSkyTop', 'skyTop'],
  ['uSkyMid', 'skyMid'],
  ['uSkyLow', 'skyLow'],
  ['uHorizon', 'horizon'],
  ['uSunTop', 'sunTop'],
  ['uSunBottom', 'sunBottom'],
  ['uGround', 'ground'],
  ['uGrid', 'grid'],
  ['uSkyGrid', 'skyGrid'],
  ['uMountain', 'mountain'],
  ['uRidge', 'ridge'],
  ['uRoad', 'road'],
  ['uRoadLine', 'roadLine'],
  ['uPalm', 'palm'],
  ['uTapeShell', 'tapeShell'],
  ['uTapeLabel', 'tapeLabel'],
  ['uTapeStripe', 'tapeStripe'],
  ['uTapeStripe2', 'tapeStripe2'],
]

/* Clicks it takes to send the mixtape sprinting off over the horizon */
const CLICKS_TO_BLAST_OFF = 15
/* How much faster the world rolls with each click */
const SPEED_PER_CLICK = 1.2
/* Seconds between the twinkle and a fresh mixtape walking back in, and how long that walk-in takes */
const GONE_FOR = 2.8
const RETURN_FOR = 1.3
/* Seconds of the sprint spent running down the road before it launches into the sky, and the flight itself */
const RUN_FOR = 0.35
const FLY_FOR = 1.1

type TapePhase = 'walk' | 'sprint' | 'gone' | 'return'

export class SunsetRenderer {
  private readonly gl: WebGL2RenderingContext
  private readonly canvas: HTMLCanvasElement
  private readonly sceneProg: WebGLProgram
  private readonly presentProg: WebGLProgram
  private readonly sceneLoc: Record<string, WebGLUniformLocation | null> = {}
  private readonly presentLoc: Record<string, WebGLUniformLocation | null> = {}
  private scene: RenderTarget | null = null
  private sceneW = 0
  private sceneH = 0
  private w = 0
  private h = 0
  private pxScale = 1
  /* The mixtape's run: distance rolled, walk frames taken, how fast the world goes and how fast it is heading for */
  private lastTime = -1
  private travelled = 0
  private walkPhase = 0
  private speed = 1
  private clicks = 0
  private phase: TapePhase = 'walk'
  private phaseTime = 0
  private tapeZ = 4
  private hopAt = -10
  private twinkleAt = -10
  private twinkleX = 0
  private twinkleY = 0
  private tapeBox = { x: 0, y: 0, artPx: 1, hop: 0 }
  private launch = { x: 0, y: 0, artPx: 0 }
  private readonly onPointerDown = (e: PointerEvent) => {
    if (this.phase === 'walk' && this.hitTape(e)) this.click()
  }
  private readonly onPointerMove = (e: PointerEvent) => {
    this.canvas.style.cursor = this.phase === 'walk' && this.hitTape(e) ? 'pointer' : ''
  }

  constructor(canvas: HTMLCanvasElement) {
    const gl = createVisualizerContext(canvas)
    this.gl = gl
    this.canvas = canvas
    canvas.addEventListener('pointerdown', this.onPointerDown)
    canvas.addEventListener('pointermove', this.onPointerMove)
    this.sceneProg = buildProgram(gl, FULLSCREEN_VERT, SCENE_FRAG)
    this.presentProg = buildProgram(gl, FULLSCREEN_VERT, PRESENT_FRAG)
    for (const name of SCENE_UNIFORMS) this.sceneLoc[name] = gl.getUniformLocation(this.sceneProg, name)
    for (const name of PRESENT_UNIFORMS) this.presentLoc[name] = gl.getUniformLocation(this.presentProg, name)
  }

  resize(w: number, h: number, pxScale: number): void {
    this.w = w
    this.h = h
    this.pxScale = pxScale
    this.gl.canvas.width = w
    this.gl.canvas.height = h
  }

  // The low resolution target, sized so one of its pixels covers `pixelSize` CSS pixels
  private ensureScene(pixelSize: number): void {
    const block = Math.max(1, pixelSize * this.pxScale)
    const sw = Math.max(1, Math.round(this.w / block))
    const sh = Math.max(1, Math.round(this.h / block))
    if (this.scene && sw === this.sceneW && sh === this.sceneH) return
    destroyRenderTarget(this.gl, this.scene)
    this.scene = createRenderTarget(this.gl, sw, sh, false)
    const { gl } = this
    gl.bindTexture(gl.TEXTURE_2D, this.scene.tex)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
    this.sceneW = sw
    this.sceneH = sh
  }

  // Whether a pointer event lands on the mixtape, using the same placement the shader draws it with
  private hitTape(e: PointerEvent): boolean {
    const rect = this.canvas.getBoundingClientRect()
    if (rect.height === 0) return false
    const sx = (e.clientX - rect.left) / rect.height
    const sy = (rect.bottom - e.clientY) / rect.height
    const { x, y, artPx, hop } = this.tapeBox
    const ax = (sx - x) / artPx
    const ay = (sy - y) / artPx - hop
    return ax >= -27 && ax <= 27 && ay >= -2 && ay <= 41
  }

  // A click speeds the world up a notch and makes the mixtape hop; enough of them and it sprints off
  private click(): void {
    this.clicks++
    this.hopAt = this.lastTime
    if (this.clicks >= CLICKS_TO_BLAST_OFF) {
      this.phase = 'sprint'
      this.phaseTime = 0
    }
  }

  /* Advances the run by the time since the last frame and works out where the mixtape stands on screen, in canvas
     heights, snapped so its art pixels land on whole drawn pixels */
  private stepTape(t: number, params: SunsetParams): { x: number, y: number, artPx: number, hop: number } {
    const dt = this.lastTime < 0 ? 0 : Math.min(Math.max(t - this.lastTime, 0), 0.1)
    this.lastTime = t
    this.phaseTime += dt
    const base = Math.max(1.5, params.tapeDistance)

    const clicked = Math.pow(SPEED_PER_CLICK, Math.min(this.clicks, CLICKS_TO_BLAST_OFF))
    const target = this.phase === 'sprint' ? clicked * 1.3 : (this.phase === 'gone' ? 1 : clicked)
    this.speed += (target - this.speed) * (1 - Math.exp(-dt * 3))
    this.travelled += dt * params.travelSpeed * this.speed
    this.walkPhase += dt * Math.min(params.walkRate * this.speed, 28)

    if (this.phase === 'walk') {
      this.tapeZ = base
    } else if (this.phase === 'sprint') {
      if (this.phaseTime < RUN_FOR) this.tapeZ += dt * (4 + 40 * this.phaseTime * this.phaseTime)
    } else if (this.phase === 'gone') {
      if (this.phaseTime > GONE_FOR) {
        this.phase = 'return'
        this.phaseTime = 0
        this.clicks = 0
      }
    } else {
      const u = Math.min(this.phaseTime / RETURN_FOR, 1)
      this.tapeZ = 1.7 + (base - 1.7) * (1 - Math.pow(1 - u, 3))
      if (u >= 1) this.phase = 'walk'
    }

    const H = this.sceneH
    const aspect = this.sceneW / H
    const vx = params.vanishX * aspect
    const hy = 1 - params.horizonY
    const z = Math.max(1.5, this.tapeZ)
    const rawPx = Math.max(0.05, params.tapeSize) / 40 / z * H
    const artPx = (rawPx >= 1 ? Math.round(rawPx) : rawPx) / H
    /* Kept wholly on screen, even where a narrow, tall screen would put its stretch of road off the edge */
    const halfW = 27 * artPx + 2 / H
    let x = vx + (params.roadOffset + params.tapeLane * params.roadWidth) / z
    x = Math.min(Math.max(x, halfW), Math.max(halfW, aspect - halfW))
    const y = hy - 1 / z

    let snapX = Math.floor(x * H) / H
    let snapY = Math.floor(y * H) / H
    let size = artPx

    /* The sprint: a dash down the road, then a launch off it in an arc up into the open sky beside the card, shrinking
       all the way, until it twinkles out like a villain blasting off */
    if (this.phase === 'sprint') {
      if (this.phaseTime < RUN_FOR) {
        this.launch = { x: snapX, y: snapY, artPx }
      } else {
        const u = Math.min((this.phaseTime - RUN_FOR) / FLY_FOR, 1)
        const tx = Math.min(this.launch.x + 0.45, aspect - 0.1)
        const ty = hy + 0.3
        const cx = this.launch.x + 0.1
        const cy = ty + 0.2
        const a = (1 - u) * (1 - u)
        const b = 2 * (1 - u) * u
        const c = u * u
        snapX = a * this.launch.x + b * cx + c * tx
        snapY = a * this.launch.y + b * cy + c * ty
        size = this.launch.artPx * Math.pow(1 - u, 1.3) + 0.02 / H
        if (u >= 1) {
          this.phase = 'gone'
          this.phaseTime = 0
          this.twinkleAt = t
          this.twinkleX = tx
          this.twinkleY = ty
        }
      }
    }

    const since = (t - this.hopAt) / 0.28
    const hop = since >= 0 && since < 1 ? Math.floor(5 * Math.sin(Math.PI * since)) : 0
    this.tapeBox = { x: snapX, y: snapY, artPx: size, hop }
    return this.tapeBox
  }

  render(timeSec: number, params: SunsetParams): void {
    const { gl } = this
    if (this.w === 0 || this.h === 0) return
    this.ensureScene(params.pixelSize)
    const scene = this.scene as RenderTarget

    let loc = this.sceneLoc
    gl.bindFramebuffer(gl.FRAMEBUFFER, scene.fbo)
    gl.viewport(0, 0, this.sceneW, this.sceneH)
    gl.useProgram(this.sceneProg)
    gl.uniform2f(loc.uRes, this.sceneW, this.sceneH)
    for (const [uniform, key] of COLOR_UNIFORMS) gl.uniform3fv(loc[uniform], hexToRgb(params[key] as string))
    gl.uniform2f(loc.uVanish, params.vanishX, params.horizonY)
    gl.uniform1f(loc.uSunSize, params.sunSize)
    gl.uniform1f(loc.uSunSet, params.sunSet)
    gl.uniform1f(loc.uSunStripes, params.sunStripes)
    gl.uniform1f(loc.uGridSize, Math.max(0.05, params.gridSize))
    gl.uniform1f(loc.uSkyGridAmount, params.skyGridAmount)
    gl.uniform1f(loc.uRoadOffset, params.roadOffset)
    gl.uniform1f(loc.uRoadWidth, Math.max(0.05, params.roadWidth))
    gl.uniform1f(loc.uMountainHeight, params.mountainHeight)
    gl.uniform1f(loc.uPalmSize, Math.max(0.05, params.palmSize))
    gl.uniform1f(loc.uStars, params.stars)
    gl.uniform1f(loc.uLevels, params.colorLevels)
    gl.uniform1f(loc.uDither, params.dither)
    gl.uniform1f(loc.uTime, timeSec)
    const tape = this.stepTape(timeSec, params)
    gl.uniform2f(loc.uTapeAt, tape.x, tape.y)
    gl.uniform1f(loc.uArtPx, tape.artPx)
    gl.uniform1f(loc.uTapeZ, this.tapeZ)
    const airborne = this.phase === 'sprint' && this.phaseTime >= RUN_FOR
    gl.uniform1f(loc.uTapeShow, this.phase === 'gone' ? 0 : (airborne ? 0.5 : 1))
    gl.uniform3f(loc.uWalk, Math.floor(this.walkPhase) % 4, Math.floor(this.walkPhase) * 0.06, tape.hop)
    gl.uniform1f(loc.uTravelled, this.travelled)
    const age = timeSec - this.twinkleAt
    gl.uniform4f(loc.uTwinkle, this.twinkleX, this.twinkleY, age, age >= 0 && age < 0.9 ? 1 : 0)
    gl.uniform1f(loc.uPalmSway, params.palmSway)
    gl.drawArrays(gl.TRIANGLES, 0, 3)

    loc = this.presentLoc
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.viewport(0, 0, this.w, this.h)
    gl.useProgram(this.presentProg)
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, scene.tex)
    gl.uniform1i(loc.uScene, 0)
    gl.uniform2f(loc.uRes, this.w, this.h)
    gl.uniform2f(loc.uSceneRes, this.sceneW, this.sceneH)
    gl.uniform1f(loc.uScanlines, params.scanlines)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }

  dispose(): void {
    this.canvas.removeEventListener('pointerdown', this.onPointerDown)
    this.canvas.removeEventListener('pointermove', this.onPointerMove)
    this.canvas.style.cursor = ''
    destroyRenderTarget(this.gl, this.scene)
    this.gl.deleteProgram(this.sceneProg)
    this.gl.deleteProgram(this.presentProg)
  }
}
