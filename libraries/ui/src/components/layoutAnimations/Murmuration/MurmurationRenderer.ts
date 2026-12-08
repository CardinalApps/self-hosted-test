import {
  FULLSCREEN_VERT,
  RenderTarget,
  buildProgram,
  createRenderTarget,
  createVisualizerContext,
  destroyRenderTarget,
  hexToRgb,
} from '../../visualizers/visualizerCore/glUtils'

import { BODY_ALONG, FollowFrame, PATH_SAMPLES, PATH_STEP, birdOnScreen, followFrame } from './flock'
import { LeaderPath } from './leader'
import { MAX_RIPPLES, RIPPLE_LIFE, RippleSchedule } from './ripples'
import { ArcState, SongArc } from './songArc'

export interface MurmurationParams {
  /* The dark water at the top of the hero, furthest away */
  skyTop: string
  /* The dark water at the bottom, nearest, a touch lighter */
  skyBottom: string
  /* Colour of the faint sky light the water catches at night */
  waterColor: string
  /* How much of the water shows at night, 0..1; 0 leaves only the flock's light on it */
  nightVisibility: number
  /* Height of the ripple rings; they read as tilted light, so this is how strongly they catch it */
  rippleStrength: number
  /* Touchdowns a second in the verse */
  rippleRate: number
  /* Touchdowns a second at the height of the hook */
  hookRippleRate: number
  /* How fast a ring spreads, in hero heights a second */
  rippleSpeed: number
  /* Distance between a ring's crests, in hero heights */
  rippleSize: number
  /* The warm sheen the flock's light makes on the rippled surface, 0..2 */
  satin: number
  /* The flock's soft reflection in the water, 0..2 */
  reflection: number
  /* How much the flock lights the water around it, 0..3 */
  illumination: number
  /* How far that light reaches, in hero heights */
  illuminationFalloff: number
  /* Darkening toward the edges, 0..1 */
  vignette: number
  /* Number of birds in a hero 900 CSS pixels tall; taller and shorter heroes scale it with their area */
  count: number
  /* Radius of the leader in CSS pixels, and how much soft light surrounds it, 0..2 */
  leaderSize: number
  leaderGlow: number
  /* How many turns the leader makes; 1 is about one every two seconds in the verse */
  leaderSpeed: number
  /* How much of the hero it roams, 0..1; at 1 it swoops all the way left, above and below the card */
  leaderRange: number
  /* How bold its moves are, 0..2: wider turns, more loops and more bounces */
  daring: number
  /* How often it dips to the water, 0..2 */
  dipRate: number
  /* How high it flies and how hard it bounces off the water, 0..2 */
  dipDepth: number
  /* Seconds the middle of the flock trails the leader, and how far either side of that its front and tail ride */
  lagMean: number
  lagSpread: number
  /* How much the path the flock follows is softened, 0..2; the further back a bird rides, the softer its path */
  smoothing: number
  /* Slow gusts that push the flock's tail about, 0..3 */
  wind: number
  /* How closely the flock follows its leader outside the hook, 0..1 */
  coupling: number
  /* How far it breaks away to do its own thing as the hook lands, 0..1 */
  breakaway: number
  /* How much wider it bursts on the hook, 0..3 */
  burstSize: number
  /* Radius of a bird in CSS pixels; below a device pixel it dims rather than shrinks */
  pointSize: number
  /* Light each bird adds */
  brightness: number
  /* Length of the flock in hero heights */
  flockSize: number
  /* The middle of the leader's home ground, as a share of the hero's width and height */
  centerX: number
  centerY: number
  /* Depth of the sheet of birds as a share of its length */
  thickness: number
  /* How much the sheet twists and folds over itself, 0..2 */
  fold: number
  /* How fast the flock's folds turn over at rest */
  drift: number
  /* Seconds of verse, build, hook and settle; each pass through the song varies them */
  verseLength: number
  buildLength: number
  hookLength: number
  settleLength: number
  /* How much each pass differs from the last, 0..1 */
  variation: number
  /* How much the flock draws in through the build, 0..0.8 */
  tightness: number
  /* Size of the hook's rolling wave, 0..2 */
  surgeSize: number
  /* Strength of the agitation waves that ripple through the flock, 0..2 */
  agitation: number
  /* Flock lengths an agitation wave crosses per second */
  agitationSpeed: number
  /* Colour of the flock in the verse, when it is loose and cool */
  verseColor: string
  /* Colour it warms toward through the build */
  buildColor: string
  /* Colour at the height of the hook */
  hookColor: string
  /* Colour of the leader, the one bird that stands out */
  accentColor: string
  /* Global time scale */
  speed: number
  /* Dither against banding in the dark water, 0..1 */
  grain: number
}

/* Points in the leader's trail, head included, and the seconds between them */
const TRAIL = 14
const TRAIL_STEP = 0.022

/* The water, drawn at half resolution since everything on it is soft. The hero is a plane of water seen from above
   at a gentle angle. Its surface slopes come from a slow swell plus the ripple rings the flock sets off, and they
   decide how it catches light: a little sky at night, and the flock's own light as it warms */
const WATER_FRAG = `#version 300 es
precision highp float;
precision highp int;
#define MAX_RIPPLES ${MAX_RIPPLES}
#define TAU 6.28318531
uniform vec2 uRes;
uniform float uTime;
uniform vec3 uView;
uniform vec3 uSkyTop;
uniform vec3 uSkyBottom;
uniform vec3 uWaterColor;
uniform float uNight;
uniform vec4 uRipples[MAX_RIPPLES];
uniform int uRippleCount;
uniform float uRippleStrength;
uniform float uRippleSpeed;
uniform float uRippleSize;
uniform sampler2D uLight;
uniform vec3 uLightPos;
uniform vec3 uLightColor;
uniform float uFalloff;
uniform float uIllumination;
uniform float uSatin;
uniform float uReflection;
uniform float uMirror;
uniform float uVignette;
uniform vec4 uLeader;
uniform vec3 uLeaderColor;
uniform vec3 uLeaderLight;
out vec4 outColor;

void main() {
  vec2 uv = gl_FragCoord.xy / uRes;
  float aspect = uRes.x / uRes.y;
  vec2 s = vec2(uv.x * aspect, 1.0 - uv.y);

  // Screen to water plane: rows nearer the top lie further away
  float z = (1.0 + uView.y) / (s.y + uView.y);
  vec2 P = vec2((s.x - uView.x) * z, z * (1.0 + uView.y) / uView.z);

  /* Surface slope: a slow swell of three long waves and some fine wavelets, then each ripple ring as a short packet of crests travelling
     out from its touchdown, fading as it spreads */
  vec2 slope = 0.035 * vec2(0.8, 0.6) * cos(dot(P, vec2(4.2, 3.1)) - uTime * 0.35)
    + 0.03 * vec2(-0.5, 0.86) * cos(dot(P, vec2(-3.4, 5.9)) - uTime * 0.29 + 1.7)
    + 0.02 * vec2(0.97, -0.26) * cos(dot(P, vec2(9.1, -2.4)) - uTime * 0.47 + 4.1);
  // Fine wavelets with crests running across the view, which break reflections into slivers
  vec2 fine = 0.012 * vec2(0.13, 0.99) * cos(dot(P, vec2(8.0, 62.0)) - uTime * 1.3)
    + 0.009 * vec2(-0.12, 0.99) * cos(dot(P, vec2(-11.0, 91.0)) - uTime * 1.7 + 2.3);
  slope += fine;
  float sigma = 0.9 * uRippleSize;
  for (int i = 0; i < MAX_RIPPLES; i++) {
    if (i >= uRippleCount) break;
    vec4 rp = uRipples[i];
    vec2 d = P - rp.xy;
    float r = length(d);
    float x = r - uRippleSpeed * rp.z;
    if (abs(x) > 3.0 * sigma) continue;
    float amp = rp.w * exp(-rp.z * 0.45) / sqrt(1.0 + r / uRippleSize) * smoothstep(0.0, 0.4, rp.z);
    slope += d / max(r, 1e-4) * amp * exp(-0.5 * x * x / (sigma * sigma)) * sin(TAU * x / uRippleSize);
  }
  slope *= uRippleStrength;
  vec3 n = normalize(vec3(-slope.x, 1.0, -slope.y));

  vec3 V = normalize(vec3(0.0, 1.0, -0.8));
  vec3 R = reflect(-V, n);
  float grazing = pow(clamp(1.0 - R.y, 0.0, 1.0), 3.0);

  vec3 col = mix(uSkyTop, uSkyBottom, smoothstep(0.0, 1.0, s.y));

  // Night: the water only shows where its slopes catch the faint sky toward the horizon
  col += uWaterColor * uNight * (0.04 + 1.6 * grazing);

  /* The flock's light: a wide glow on the water under and around it, falling off with distance, and a satin sheen
     where the ripples tilt its light toward the eye */
  vec3 glow = textureLod(uLight, uv, 3.5).rgb * 1.3 + textureLod(uLight, uv, 2.2).rgb * 0.5;
  col += glow * uIllumination * (0.06 + 2.5 * grazing);

  vec3 L = uLightPos - vec3(P.x, 0.0, P.y);
  float dist = length(L.xz);
  float reach = 1.0 / (1.0 + dist * dist / (uFalloff * uFalloff));
  float spec = max(dot(reflect(-normalize(L), n), V), 0.0);
  col += uLightColor * reach * uSatin * (pow(spec, 24.0) * 0.9 + pow(spec, 5.0) * 0.12);

  /* The reflection: the flock mirrored below its lowest edge, pulled about by the slopes and broken into slivers
     along the swell's crests, fading with depth */
  float below = s.y - uMirror;
  float slivers = clamp(0.3 + 28.0 * (slope.y - 0.4 * slope.x), 0.0, 1.8);
  if (below > 0.0 && uReflection > 0.0) {
    vec2 m = vec2(s.x, uMirror - below * 0.8) + slope * vec2(0.4, 1.2);
    vec3 refl = textureLod(uLight, vec2(m.x / aspect, 1.0 - m.y), 0.6).rgb;
    col += refl * slivers * uReflection * exp(-below / 0.35) * smoothstep(0.0, 0.03, below);
  }

  /* The leader's own red light: its reflection mirrored about the water straight beneath it, so its dips meet their
     reflection as it touches down, and as it skims low a glint on the ripples close around it */
  vec3 LL = vec3(uLeaderLight.x, 0.03, uLeaderLight.z) - vec3(P.x, 0.0, P.y);
  float lreach = uLeaderLight.y / (1.0 + dot(LL.xz, LL.xz) / 0.002);
  float lspec = max(dot(reflect(-normalize(LL), n), V), 0.0);
  col += uLeaderColor * lreach * pow(lspec, 24.0);
  float lbelow = s.y - uLeader.z;
  if (lbelow > 0.0) {
    vec2 lm = (vec2(s.x, uLeader.z - lbelow * 0.8) + slope * vec2(0.4, 1.2) - uLeader.xy) * vec2(1.0, 0.3);
    float spot = exp(-dot(lm, lm) / 0.000016) + 0.15 * exp(-dot(lm, lm) / 0.00015);
    col += uLeaderColor * uLeader.w * spot * slivers * exp(-lbelow / 0.3) * smoothstep(0.0, 0.006, lbelow);
  }

  vec2 vc = uv - 0.5;
  col *= 1.0 - uVignette * dot(vc, vc) * 1.6;
  outColor = vec4(col, 1.0);
}
`

const PRESENT_FRAG = `#version 300 es
precision highp float;
uniform sampler2D uWater;
uniform vec2 uRes;
uniform float uTime;
uniform float uGrain;
out vec4 outColor;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 345.45));
  p += dot(p, p + 34.345);
  return fract(p.x * p.y);
}

void main() {
  vec3 col = texture(uWater, gl_FragCoord.xy / uRes).rgb;
  col += (hash21(gl_FragCoord.xy + fract(uTime) * 17.0) - 0.5) * uGrain * (2.0 / 255.0);
  outColor = vec4(col, 1.0);
}
`

const FLOCK_VERT = `#version 300 es
precision highp float;
precision highp int;
#define TAU 6.28318531
#define PATH_SAMPLES ${PATH_SAMPLES}
#define PATH_STEP ${PATH_STEP}
#define BODY_ALONG ${BODY_ALONG}
uniform vec2 uRes;
uniform float uPxScale;
uniform vec4 uPath[PATH_SAMPLES];
uniform vec4 uAnchor;
uniform float uCoupling;
uniform float uBurst;
uniform float uLagMean;
uniform float uLagSpread;
uniform float uWind;
uniform float uFlockSize;
uniform float uThickness;
uniform float uFold;
uniform float uPhase;
uniform float uTension;
uniform float uTightness;
uniform float uSurge;
uniform float uSurgeSize;
uniform float uWave;
uniform float uWaveDir;
uniform float uSeed;
uniform vec3 uAgitation;
uniform float uAgitationGain;
uniform float uPointPx;
uniform float uBrightness;
uniform vec3 uColor;
uniform int uLightPass;
uniform int uStride;
uniform float uLightGain;
out vec3 vColor;
out vec2 vCentre;
out float vSigma;

uint hash(uint x) {
  x ^= x >> 16;
  x *= 0x7feb352dU;
  x ^= x >> 15;
  x *= 0x846ca68bU;
  x ^= x >> 16;
  return x;
}

float rnd(uint id, uint salt) {
  return float(hash(id * 3u + salt) >> 8) / 16777216.0;
}

vec2 rotate(vec2 v, float a) {
  float c = cos(a);
  float s = sin(a);
  return vec2(c * v.x - s * v.y, s * v.x + c * v.y);
}

// The leader's softened path at any lag: screen x, y, the water's y beneath it, and its heading
vec4 pathAt(float lag) {
  float f = clamp(lag / PATH_STEP, 0.0, float(PATH_SAMPLES) - 2.001);
  int i = int(f);
  float x = f - float(i);
  vec4 p0 = uPath[max(i - 1, 0)];
  vec4 p1 = uPath[i];
  vec4 p2 = uPath[i + 1];
  vec4 p3 = uPath[min(i + 2, PATH_SAMPLES - 1)];
  return p1 + 0.5 * x * (p2 - p0 + x * (2.0 * p0 - 5.0 * p1 + 4.0 * p2 - p3 + x * (3.0 * (p1 - p2) + p3 - p0)));
}

void main() {
  uint id = uint(gl_VertexID * uStride);
  float ph = uPhase;

  /* Each bird's place in the flock at rest: somewhere on a lobed disc, leaning a little toward the middle, with a
     little depth. The outline's lobes drift, so the flock's silhouette keeps changing */
  float ang = rnd(id, 0u) * TAU;
  float rad = pow(rnd(id, 1u), 0.6);
  rad *= 1.0 + 0.2 * sin(3.0 * ang + ph * 0.21 + 1.3) + 0.12 * sin(5.0 * ang - ph * 0.17);
  vec2 uv = vec2(cos(ang), sin(ang)) * rad;
  float w = rnd(id, 2u) + rnd(id, 3u) - 1.0;

  /* Where along the leader's path a bird rides: the front of the flock close behind it, the tail seconds back, so
     the flock trails through the same moves like a ribbon behind a dancer. It varies smoothly over the flock, so
     neighbours stay together. When the flock breaks away it drifts about a slow middle of the path instead */
  float g = clamp(0.5 - 0.48 * uv.x + 0.1 * sin(2.3 * uv.y + 1.7 * uv.x + uSeed * 6.0) + 0.08 * (rnd(id, 8u) - 0.5), 0.0, 1.0);
  g = pow(g, 1.3);
  vec4 c = mix(uAnchor, pathAt(max(0.1, uLagMean + uLagSpread * (2.0 * g - 1.0))), uCoupling);

  /* The flock is a sheet, drawn in through the build and burst wide as the hook lands, unevenly, in lobes */
  float burst = uBurst * (0.7 + 0.5 * sin(3.1 * uv.x + 2.3 * uv.y + uSeed * 9.0));
  float len = 0.5 * uFlockSize * mix(1.0, 1.0 - uTightness, uTension * (1.0 - uSurge)) * (1.0 + 0.5 * burst);
  // Following, it narrows toward the front, so the flock draws together into the leader it chases
  float taper = mix(1.0, 0.2 + 0.8 * smoothstep(0.0, 0.6, g), uCoupling);
  float bloom = 1.0 + 1.3 * burst;
  vec3 p = vec3(uv.x * len * mix(1.0, BODY_ALONG, uCoupling), uv.y * len * mix(0.55, 0.4, uTension) * taper * bloom,
    w * len * uThickness * mix(1.0, 0.55, uTension) * bloom);

  /* The hook's wave rolls along the sheet's length, turning it over as it passes */
  float crest = exp(-pow((uv.x * uWaveDir - uWave) / 0.42, 2.0)) * uSurge * uSurgeSize;

  /* The sheet twists along its length; where it turns edge-on the birds crowd into bright ribbons, and where it
     faces the viewer they thin out */
  float twist = 0.6 + uFold * (0.9 * sin(1.4 * uv.x + ph * 0.21) + 0.5 * sin(2.9 * uv.x - ph * 0.33 + 2.0))
    + crest * (2.4 + 0.8 * uSeed);
  p.yz = rotate(p.yz, twist);

  // A second, slower fold across its width, so ribbons cross as well as run along the flock
  p.xz = rotate(p.xz, uFold * 0.75 * sin(1.8 * uv.y + ph * 0.15 + 0.5) + crest * 0.5 * uv.y);

  // It also bows and curls, so the sheet folds over itself
  p.y += len * (0.25 * uFold * sin(1.2 * uv.x + ph * 0.17) * (1.0 - 0.6 * uCoupling) + 0.35 * crest);
  p.z += len * (0.4 * cos(0.9 * uv.x - ph * 0.13) + 0.3 * uFold * sin(1.6 * uv.y + ph * 0.19));

  /* Agitation: a fast band that ripples through the flock on its own, lifting and lighting the birds it passes */
  vec2 agDir = vec2(cos(uAgitation.z), sin(uAgitation.z));
  float band = exp(-pow(dot(uv, agDir) - uAgitation.x, 2.0) / 0.05) * uAgitation.y * uAgitationGain;
  p.y += band * len * 0.08;

  /* Its length turns to lie along the way it is flying, all of it behind the stretch of path it rides while it
     follows, so the leader stays out in front */
  p.x -= len * BODY_ALONG * uCoupling;
  p.xz = rotate(p.xz, 0.3 + 0.35 * sin(ph * 0.08));
  p.xy = rotate(p.xy, c.w + 0.15 * sin(ph * 0.061 + 1.0) + uSurge * uSurgeSize * 0.12 * uWaveDir);

  /* A perspective camera three hero heights back; positions are in hero heights, y down on screen. Slow gusts push
     the tail about more than the front */
  float k = 3.0 / (3.0 - p.z);
  float gust = uWind * pow(g, 1.5) * 0.09 * uCoupling;
  vec2 wind = gust * vec2(sin(ph * 0.23 + 2.1 * g + 1.3 * uv.y), 0.6 * cos(ph * 0.19 + 1.7 * g - 1.1 * uv.y));
  vec2 screen = c.xy + vec2(p.x, -p.y) * k + wind;
  vec2 device = screen * (uRes.y);

  /* A bird is a tiny soft dot centred where it truly falls, never snapped to the pixel grid; below a pixel it
     keeps its size and gives less light, so the flock stays fine at any density */
  float r = uPointPx * k * (0.8 + 0.4 * rnd(id, 4u));
  float sigma = max(r, 0.55 * uPxScale);
  float light = uBrightness * min(1.0, (r * r) / (sigma * sigma)) * k * k;
  if (uLightPass == 1) {
    // Into the small light map every bird is a soft splat a couple of texels wide
    sigma = 1.2;
    light = uBrightness * k * k;
  }
  // Drawing in packs the birds closer, so each gives less light and the gathered flock only brightens a little
  float gathered = uTension * (1.0 - uSurge);
  light *= (0.7 + 0.3 * uTension + 0.6 * uSurge) * mix(1.0, 0.38, gathered) * (1.0 + 2.2 * band + 0.9 * crest) * (0.6 + 0.8 * rnd(id, 5u));
  // Bursting spreads the same birds over more sky, so each shines a little brighter to keep the flock as bright
  light *= 1.0 + 0.6 * burst;

  vColor = uColor * light * uLightGain * (0.9 + 0.2 * vec3(rnd(id, 6u), 0.5, rnd(id, 7u)));
  vCentre = vec2(device.x, uRes.y - device.y);
  vSigma = sigma;
  gl_PointSize = ceil(sigma * 5.0) + 1.0;
  gl_Position = vec4(device.x / uRes.x * 2.0 - 1.0, 1.0 - device.y / uRes.y * 2.0, 0.0, 1.0);
}
`

const FLOCK_FRAG = `#version 300 es
precision highp float;
in vec3 vColor;
in vec2 vCentre;
in float vSigma;
out vec4 outColor;

void main() {
  vec2 d = gl_FragCoord.xy - vCentre;
  outColor = vec4(vColor * exp(-0.5 * dot(d, d) / (vSigma * vSigma)), 1.0);
}
`

/* The leader, drawn over the flock rather than added to it so it stays red inside the brightest ribbon: a bright
   core in a soft glow at the head, and a short fading trail of where it has just been */
const LEADER_VERT = `#version 300 es
precision highp float;
#define TRAIL ${TRAIL}
uniform vec2 uRes;
uniform float uPxScale;
uniform vec2 uTrail[TRAIL];
uniform float uSize;
uniform float uGlow;
out vec2 vCentre;
out float vSigma;
out float vAlpha;
out float vHalo;

void main() {
  int i = TRAIL - 1 - gl_VertexID;
  float u = float(i) / float(TRAIL - 1);
  vec2 device = uTrail[i] * uRes.y;
  float head = i == 0 ? 1.0 : 0.0;
  vSigma = uSize * uPxScale * mix(0.75 - 0.45 * u, 1.0, head);
  vAlpha = mix(0.35 * (1.0 - u) * (1.0 - u), 1.0, head);
  vHalo = head * uGlow;
  vCentre = vec2(device.x, uRes.y - device.y);
  gl_PointSize = ceil(vSigma * (head > 0.0 ? 16.0 : 5.0)) + 1.0;
  gl_Position = vec4(device.x / uRes.x * 2.0 - 1.0, 1.0 - device.y / uRes.y * 2.0, 0.0, 1.0);
}
`

const LEADER_FRAG = `#version 300 es
precision highp float;
uniform vec3 uColor;
in vec2 vCentre;
in float vSigma;
in float vAlpha;
in float vHalo;
out vec4 outColor;

void main() {
  vec2 d = gl_FragCoord.xy - vCentre;
  float q = dot(d, d) / (vSigma * vSigma);
  float core = exp(-0.5 * q);
  float a = (core + vHalo * 0.32 * exp(-0.5 * q / 12.0)) * vAlpha;
  // The very middle runs hotter, so it reads as a light rather than a red dot
  outColor = vec4(min(uColor * (1.0 + 0.7 * core * core * step(0.5, vAlpha)), 1.0), min(a, 1.0));
}
`

const WATER_UNIFORMS = [
  'uRes',
  'uTime',
  'uView',
  'uSkyTop',
  'uSkyBottom',
  'uWaterColor',
  'uNight',
  'uRipples',
  'uRippleCount',
  'uRippleStrength',
  'uRippleSpeed',
  'uRippleSize',
  'uLight',
  'uLightPos',
  'uLightColor',
  'uFalloff',
  'uIllumination',
  'uSatin',
  'uReflection',
  'uMirror',
  'uVignette',
  'uLeader',
  'uLeaderColor',
  'uLeaderLight',
]
const PRESENT_UNIFORMS = ['uWater', 'uRes', 'uTime', 'uGrain']
const FLOCK_UNIFORMS = [
  'uRes',
  'uPxScale',
  'uPath',
  'uAnchor',
  'uCoupling',
  'uBurst',
  'uLagMean',
  'uLagSpread',
  'uWind',
  'uFlockSize',
  'uThickness',
  'uFold',
  'uPhase',
  'uTension',
  'uTightness',
  'uSurge',
  'uSurgeSize',
  'uWave',
  'uWaveDir',
  'uSeed',
  'uAgitation',
  'uAgitationGain',
  'uPointPx',
  'uBrightness',
  'uColor',
  'uLightPass',
  'uStride',
  'uLightGain',
]
const LEADER_UNIFORMS = ['uRes', 'uPxScale', 'uTrail', 'uSize', 'uGlow', 'uColor']

/* The hero height, in CSS pixels, that count is given for */
const REFERENCE_HEIGHT = 900

/* The water is drawn at this share of the canvas resolution */
const WATER_SCALE = 0.5

/* Height of the flock's light map in texels, and the most birds splatted into it; a big flock splats every nth bird */
const LIGHT_HEIGHT = 144
const LIGHT_BIRDS = 6000

/* The water plane's perspective: where the vanishing point is across (in hero heights, set per frame), how far above
   the hero the horizon sits, and how flattened circles look at the bottom edge */
const WATER_HORIZON = 2.5
const WATER_SQUASH = 0.6

/* Birds the CPU follows to find the flock's underside and middle */
const SAMPLE_BIRDS = 48

/* How high the flock's light hangs above the water, in hero heights */
const LIGHT_HEIGHT_ABOVE = 0.25

const fract = (v: number) => v - Math.floor(v)
const hashN = (n: number, salt: number) => fract(Math.sin(n * 127.1 + salt * 311.7) * 43758.5453)
const mixRgb = (a: number[], b: number[], t: number) => a.map((v, i) => v + (b[i] - v) * t)
const clamp01 = (v: number) => Math.min(1, Math.max(0, v))

type Target = RenderTarget & { w: number, h: number }

/* Settings that change only how things are drawn, never where the flock or its leader go, so changing them keeps
   the rings already on the water */
const RIPPLE_KEY_SKIP = new Set<keyof MurmurationParams>([
  'nightVisibility',
  'rippleStrength',
  'rippleSpeed',
  'rippleSize',
  'satin',
  'reflection',
  'illumination',
  'illuminationFalloff',
  'vignette',
  'count',
  'pointSize',
  'brightness',
  'leaderSize',
  'leaderGlow',
  'grain',
  'speed',
])

export class MurmurationRenderer {
  private readonly gl: WebGL2RenderingContext
  private readonly waterProg: WebGLProgram
  private readonly presentProg: WebGLProgram
  private readonly flockProg: WebGLProgram
  private readonly leaderProg: WebGLProgram
  private readonly waterLoc: Record<string, WebGLUniformLocation | null> = {}
  private readonly presentLoc: Record<string, WebGLUniformLocation | null> = {}
  private readonly flockLoc: Record<string, WebGLUniformLocation | null> = {}
  private readonly leaderLoc: Record<string, WebGLUniformLocation | null> = {}
  private readonly halfFloat: boolean
  private readonly arc = new SongArc()
  private readonly leader = new LeaderPath(this.arc)
  private readonly ripples = new RippleSchedule()
  private readonly sampleIds: number[] = []
  private readonly trail = new Float32Array(TRAIL * 2)
  private follow: FollowFrame | undefined
  private light: Target | null = null
  private water: Target | null = null
  private w = 0
  private h = 0
  private pxScale = 1

  constructor(canvas: HTMLCanvasElement) {
    const gl = createVisualizerContext(canvas)
    this.gl = gl
    this.halfFloat = !!gl.getExtension('EXT_color_buffer_float')
    this.waterProg = buildProgram(gl, FULLSCREEN_VERT, WATER_FRAG)
    this.presentProg = buildProgram(gl, FULLSCREEN_VERT, PRESENT_FRAG)
    this.flockProg = buildProgram(gl, FLOCK_VERT, FLOCK_FRAG)
    this.leaderProg = buildProgram(gl, LEADER_VERT, LEADER_FRAG)
    for (const name of WATER_UNIFORMS) this.waterLoc[name] = gl.getUniformLocation(this.waterProg, name)
    for (const name of PRESENT_UNIFORMS) this.presentLoc[name] = gl.getUniformLocation(this.presentProg, name)
    for (const name of FLOCK_UNIFORMS) this.flockLoc[name] = gl.getUniformLocation(this.flockProg, name)
    for (const name of LEADER_UNIFORMS) this.leaderLoc[name] = gl.getUniformLocation(this.leaderProg, name)
    for (let i = 0; i < SAMPLE_BIRDS; i++) this.sampleIds.push(Math.floor(hashN(i, 60) * 12000))
  }

  // Backing store size, and how many backing pixels make up one CSS pixel
  resize(w: number, h: number, pxScale: number): void {
    this.w = w
    this.h = h
    this.pxScale = pxScale
    this.gl.canvas.width = w
    this.gl.canvas.height = h
  }

  render(timeSec: number, params: MurmurationParams): void {
    const { gl } = this
    if (this.w === 0 || this.h === 0) return

    const time = timeSec * params.speed
    const arc = this.arc.at(time, params)
    const aspect = this.w / this.h
    const cssH = this.h / this.pxScale
    const count = Math.max(0, Math.round(params.count * Math.min(3, Math.max(0.3, (cssH / REFERENCE_HEIGHT) ** 2))))
    const color = this.colorAt(arc.heat, params)
    const light = this.target(this.light, Math.max(1, Math.round(LIGHT_HEIGHT * aspect)), LIGHT_HEIGHT, true)
    const water = this.target(this.water, Math.max(1, Math.round(this.w * WATER_SCALE)), Math.max(1, Math.round(this.h * WATER_SCALE)), false)
    this.light = light
    this.water = water
    const follow = followFrame(this.leader, time, arc, params, aspect, this.follow)
    this.follow = follow

    // The flock's light map: a share of the birds splatted small and soft, then mipmapped into ever wider glows
    this.setFlockUniforms(arc, params, color, follow)
    const loc = this.flockLoc
    gl.bindFramebuffer(gl.FRAMEBUFFER, light.fbo)
    gl.viewport(0, 0, light.w, light.h)
    gl.clearColor(0, 0, 0, 1)
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE)
    gl.uniform2f(loc.uRes, light.w, light.h)
    gl.uniform1f(loc.uPxScale, light.h / cssH)
    gl.uniform1i(loc.uLightPass, 1)
    const stride = Math.max(12, Math.ceil(count / LIGHT_BIRDS))
    gl.uniform1i(loc.uStride, stride)
    gl.uniform1f(loc.uLightGain, stride * 0.01 * (40000 / Math.max(1, params.count)))
    gl.drawArrays(gl.POINTS, 0, Math.floor(count / stride))
    gl.disable(gl.BLEND)
    gl.bindTexture(gl.TEXTURE_2D, light.tex)
    gl.generateMipmap(gl.TEXTURE_2D)

    const head = this.leader.at(time, params, aspect)
    this.drawWater(time, arc, params, color, aspect, water, light, follow, head)

    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.viewport(0, 0, this.w, this.h)
    gl.useProgram(this.presentProg)
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, water.tex)
    gl.uniform1i(this.presentLoc.uWater, 0)
    gl.uniform2f(this.presentLoc.uRes, this.w, this.h)
    gl.uniform1f(this.presentLoc.uTime, time)
    gl.uniform1f(this.presentLoc.uGrain, params.grain)
    gl.drawArrays(gl.TRIANGLES, 0, 3)

    gl.useProgram(this.flockProg)
    gl.uniform2f(loc.uRes, this.w, this.h)
    gl.uniform1f(loc.uPxScale, this.pxScale)
    gl.uniform1i(loc.uLightPass, 0)
    gl.uniform1i(loc.uStride, 1)
    gl.uniform1f(loc.uLightGain, 1)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE)
    gl.drawArrays(gl.POINTS, 0, count)

    const p = [0, 0, 0]
    for (let i = 0; i < TRAIL; i++) {
      this.leader.at(time - i * TRAIL_STEP, params, aspect, p)
      this.trail[i * 2] = p[0]
      this.trail[i * 2 + 1] = p[1]
    }
    const lead = this.leaderLoc
    gl.useProgram(this.leaderProg)
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)
    gl.uniform2f(lead.uRes, this.w, this.h)
    gl.uniform1f(lead.uPxScale, this.pxScale)
    gl.uniform2fv(lead.uTrail, this.trail)
    gl.uniform1f(lead.uSize, params.leaderSize)
    gl.uniform1f(lead.uGlow, params.leaderGlow)
    gl.uniform3fv(lead.uColor, hexToRgb(params.accentColor))
    gl.drawArrays(gl.POINTS, 0, TRAIL)
    gl.disable(gl.BLEND)
  }

  // Cool and soft in the verse, warming through the build, brightest and most saturated on the hook
  private colorAt(heat: number, params: MurmurationParams): number[] {
    const verse = hexToRgb(params.verseColor)
    const build = hexToRgb(params.buildColor)
    const hook = hexToRgb(params.hookColor)
    return mixRgb(mixRgb(verse, build, clamp01(heat * 1.6)), hook, clamp01(heat * 2 - 1))
  }

  private setFlockUniforms(arc: ArcState, params: MurmurationParams, color: number[], follow: FollowFrame): void {
    const { gl } = this
    const loc = this.flockLoc
    gl.useProgram(this.flockProg)
    gl.uniform4fv(loc.uPath, follow.path)
    gl.uniform4f(loc.uAnchor, ...follow.anchor)
    gl.uniform1f(loc.uCoupling, follow.coupling)
    gl.uniform1f(loc.uBurst, follow.burst)
    gl.uniform1f(loc.uLagMean, params.lagMean)
    gl.uniform1f(loc.uLagSpread, params.lagSpread)
    gl.uniform1f(loc.uWind, params.wind)
    gl.uniform1f(loc.uFlockSize, params.flockSize)
    gl.uniform1f(loc.uThickness, params.thickness)
    gl.uniform1f(loc.uFold, params.fold)
    gl.uniform1f(loc.uPhase, arc.phase)
    gl.uniform1f(loc.uTension, arc.tension)
    gl.uniform1f(loc.uTightness, params.tightness)
    gl.uniform1f(loc.uSurge, arc.surge)
    gl.uniform1f(loc.uSurgeSize, params.surgeSize)
    gl.uniform1f(loc.uWave, arc.wave)
    gl.uniform1f(loc.uWaveDir, arc.waveDir)
    gl.uniform1f(loc.uSeed, arc.seed)
    gl.uniform3f(loc.uAgitation, ...arc.agitation)
    gl.uniform1f(loc.uAgitationGain, params.agitation)
    gl.uniform1f(loc.uPointPx, params.pointSize * this.pxScale)
    gl.uniform1f(loc.uBrightness, params.brightness * 0.16)
    gl.uniform3fv(loc.uColor, color)
  }

  // Screen (hero heights, y down) to the water plane, matching the water shader
  private toPlane(sx: number, sy: number, aspect: number): [number, number] {
    const z = (1 + WATER_HORIZON) / (sy + WATER_HORIZON)
    return [(sx - aspect / 2) * z, z * (1 + WATER_HORIZON) / WATER_SQUASH]
  }

  private drawWater(
    time: number,
    arc: ArcState,
    params: MurmurationParams,
    color: number[],
    aspect: number,
    water: Target,
    light: Target,
    follow: FollowFrame,
    head: number[],
  ): void {
    const { gl } = this
    const loc = this.waterLoc

    /* Where the flock is now, from the birds the CPU follows: its middle hangs the light over the water, and its
       lowest point is the line the reflection mirrors about */
    let cx = 0
    let cy = 0
    let lowest = 0
    for (const id of this.sampleIds) {
      const [x, y] = birdOnScreen(id, arc, params, follow)
      cx += x
      cy += y
      lowest = Math.max(lowest, y)
    }
    cx /= this.sampleIds.length
    cy /= this.sampleIds.length
    const [lx, ly] = this.toPlane(cx, Math.max(cy, lowest - 0.05), aspect)

    /* Touchdowns: every touch of the leader's leaves a ring, and on the hook the flock's low edge touches down too,
       each under one of its lowest birds at that moment, so the rings are seen to come from it */
    const key = `${aspect.toFixed(4)}:${(Object.keys(params) as (keyof MurmurationParams)[])
      .filter((k) => typeof params[k] === 'number' && !RIPPLE_KEY_SKIP.has(k)).map((k) => params[k]).join(':')}`
    const touches = this.leader.touches(time - RIPPLE_LIFE, time, params, aspect).map((touch) => {
      const [x, y] = this.toPlane(touch.x, touch.y, aspect)
      return { at: touch.at, x, y, strength: touch.strength }
    })
    const rippleCount = this.ripples.update(
      time,
      key,
      (at) => {
        const a = this.arc.at(at, params)
        return params.rippleRate + (params.hookRippleRate - params.rippleRate) * a.surge
      },
      (at, slot) => {
        const a = this.arc.at(at, params)
        const frame = followFrame(this.leader, at, a, params, aspect)
        const low = this.sampleIds
          .map((id) => birdOnScreen(id, a, params, frame))
          .sort((p, q) => q[1] - p[1])
        const [bx, by] = low[Math.floor(hashN(slot, 41) * 8)]
        const [x, y] = this.toPlane(bx + (hashN(slot, 43) - 0.5) * 0.06, by + 0.015 + (hashN(slot, 44) - 0.5) * 0.03, aspect)
        return { x, y, strength: (0.5 + 0.5 * hashN(slot, 42)) * (0.6 + 0.8 * a.heat) }
      },
      touches,
    )

    const glow = 0.15 + 0.35 * arc.tension + 1.1 * arc.surge
    const accent = hexToRgb(params.accentColor)
    const height = Math.max(0, head[2] - head[1])
    const [hx, hz] = this.toPlane(head[0], head[2], aspect)
    gl.bindFramebuffer(gl.FRAMEBUFFER, water.fbo)
    gl.viewport(0, 0, water.w, water.h)
    gl.useProgram(this.waterProg)
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, light.tex)
    gl.uniform1i(loc.uLight, 0)
    gl.uniform2f(loc.uRes, water.w, water.h)
    gl.uniform1f(loc.uTime, time)
    gl.uniform3f(loc.uView, aspect / 2, WATER_HORIZON, WATER_SQUASH)
    gl.uniform3fv(loc.uSkyTop, hexToRgb(params.skyTop))
    gl.uniform3fv(loc.uSkyBottom, hexToRgb(params.skyBottom))
    gl.uniform3fv(loc.uWaterColor, hexToRgb(params.waterColor))
    gl.uniform1f(loc.uNight, params.nightVisibility)
    gl.uniform4fv(loc.uRipples, this.ripples.data)
    gl.uniform1i(loc.uRippleCount, rippleCount)
    gl.uniform1f(loc.uRippleStrength, params.rippleStrength)
    gl.uniform1f(loc.uRippleSpeed, params.rippleSpeed)
    gl.uniform1f(loc.uRippleSize, Math.max(0.002, params.rippleSize))
    gl.uniform3f(loc.uLightPos, lx, LIGHT_HEIGHT_ABOVE, ly)
    gl.uniform3fv(loc.uLightColor, color.map((c) => c * glow * params.brightness))
    gl.uniform1f(loc.uFalloff, Math.max(0.02, params.illuminationFalloff))
    gl.uniform1f(loc.uIllumination, params.illumination * (0.25 + 0.5 * arc.tension + 1.5 * arc.surge))
    gl.uniform1f(loc.uSatin, params.satin)
    gl.uniform1f(loc.uReflection, params.reflection * (0.5 + 0.5 * arc.heat))
    gl.uniform1f(loc.uMirror, lowest + 0.01)
    gl.uniform1f(loc.uVignette, params.vignette)
    gl.uniform4f(loc.uLeader, head[0], head[1], head[2], params.reflection * 1.4)
    gl.uniform3fv(loc.uLeaderColor, accent.map((c) => c * params.leaderGlow))
    gl.uniform3f(loc.uLeaderLight, hx, Math.exp(-height / 0.025), hz)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }

  // Keeps an offscreen target at the given size, rebuilding it when the size changes
  private target(current: Target | null, w: number, h: number, mipmapped: boolean): Target {
    if (current && current.w === w && current.h === h) {
      return current
    }
    const { gl } = this
    destroyRenderTarget(gl, current)
    const next = { ...createRenderTarget(gl, w, h, this.halfFloat), w, h }
    if (mipmapped) {
      gl.bindTexture(gl.TEXTURE_2D, next.tex)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
    }
    return next
  }

  dispose(): void {
    const { gl } = this
    destroyRenderTarget(gl, this.light)
    destroyRenderTarget(gl, this.water)
    gl.deleteProgram(this.waterProg)
    gl.deleteProgram(this.presentProg)
    gl.deleteProgram(this.flockProg)
    gl.deleteProgram(this.leaderProg)
  }
}
