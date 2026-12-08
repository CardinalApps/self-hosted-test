import { FULLSCREEN_VERT, buildProgram, createVisualizerContext, hexToRgb } from '../../visualizers/visualizerCore/glUtils'

import { MAX_LINES, TrainSchedule } from './trainSchedule'

export interface PerforationParams {
  /* The darkest charcoal, where the gradient settles */
  base: string
  /* The lighter charcoal the gradient rises into */
  baseLight: string
  /* Light grey drifted into the gradient in soft patches */
  highlight: string
  /* How much of the highlight shows, 0..1 */
  highlightAmount: number
  /* Size of the highlight patches: lower is broader */
  bgScale: number
  /* How fast the highlight patches drift */
  bgDrift: number
  /* Darkening toward the edges, 0..1 */
  vignette: number
  /* Distance between grid lines in CSS pixels */
  cellSize: number
  /* Distance between dots along a line in CSS pixels; snapped so every cell holds a whole number of dots */
  dotSpacing: number
  /* Dot radius in CSS pixels */
  dotRadius: number
  /* Colour of an unlit dot */
  dotColor: string
  /* Opacity of an unlit dot, 0..1; 0 hides the grid until a train lights it */
  dotOpacity: number
  /* How much a lit dot swells, 0..1 */
  dotBloom: number
  /* Train colours; each train picks a blend of the two */
  lightColor: string
  lightColor2: string
  /* Colour of the accent trains, one of which is always on its way */
  accentColor: string
  /* Seconds after an accent train's head leaves the screen before the next one sets off */
  accentGap: number
  /* Brightness of a lit dot */
  intensity: number
  /* Average speed of a train in CSS pixels per second */
  trainSpeed: number
  /* Length of the fading tail behind a train's head, in CSS pixels */
  trainLength: number
  /* Softness of the leading edge, in CSS pixels */
  trainLead: number
  /* Share of the time a line carries a train at an even horizontal/vertical split, 0..0.95; never two at once */
  density: number
  /* Share of trains that run along the horizontal lines, 0..1 */
  horizontalShare: number
  /* Light spilling along the line around the lit dots, 0..1 */
  glow: number
  /* Half-width of that spill in CSS pixels */
  glowWidth: number
  /* Global time scale */
  speed: number
  /* Dither against banding in the dark gradient, 0..1 */
  grain: number
}

const FRAG = `#version 300 es
precision highp float;
#define MAX_LINES ${MAX_LINES}
uniform vec2 uRes;
uniform float uPxScale;
uniform float uTime;
uniform vec3 uBase;
uniform vec3 uBaseLight;
uniform vec3 uHighlight;
uniform float uHighlightAmount;
uniform float uBgScale;
uniform float uBgDrift;
uniform float uVignette;
uniform float uCell;
uniform float uDot;
uniform float uDotRadius;
uniform vec3 uDotColor;
uniform float uDotOpacity;
uniform float uDotBloom;
uniform vec3 uLight;
uniform vec3 uLight2;
uniform vec3 uAccent;
uniform float uIntensity;
uniform float uTrainLength;
uniform float uTrainLead;
uniform vec4 uRowTrain[MAX_LINES];
uniform vec4 uColTrain[MAX_LINES];
uniform int uRowCount;
uniform int uColCount;
uniform float uGlow;
uniform float uGlowWidth;
uniform float uGrain;
out vec4 outColor;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 345.45));
  p += dot(p, p + 34.345);
  return fract(p.x * p.y);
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

/* The light a line's train puts on the point x CSS pixels along it: rgb is the light, a its
   brightness. Which train runs where is decided on the CPU (see TrainSchedule); each line's current
   train arrives as head position, direction, colour blend and accent flag */
vec4 trainAt(float orient, float line, float x) {
  int i = int(line);
  if (i < 0 || i >= (orient < 0.5 ? uRowCount : uColCount)) {
    return vec4(0.0);
  }
  vec4 train = orient < 0.5 ? uRowTrain[i] : uColTrain[i];
  if (train.y == 0.0) {
    return vec4(0.0);
  }
  float behind = (train.x - x) * train.y;
  float b = behind >= 0.0
    ? exp(-3.0 * behind / max(uTrainLength, 1.0))
    : exp(behind / max(uTrainLead, 0.5));
  vec3 colour = train.w > 0.5 ? uAccent : mix(uLight, uLight2, train.z);
  return vec4(colour * b, b);
}

void main() {
  vec2 size = uRes / uPxScale;
  vec2 p = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uPxScale;
  vec2 uv = p / size;
  float t = uTime;

  /* Charcoal gradient, lightest at the top left, with slow patches of grey drifting through it */
  float g = clamp(0.55 * uv.x + 0.75 * uv.y - 0.15, 0.0, 1.0);
  vec3 col = mix(uBaseLight, uBase, smoothstep(0.0, 1.0, g));
  vec2 np = p / size.y * uBgScale + vec2(0.013, -0.009) * t * uBgDrift;
  float n = 0.65 * vnoise(np) + 0.35 * vnoise(np * 2.1 + 4.7);
  col = mix(col, uHighlight, uHighlightAmount * smoothstep(0.45, 0.85, n));
  vec2 vc = uv - 0.5;
  col *= 1.0 - uVignette * dot(vc, vc) * 1.6;

  /* The grid is centred so the margins match on both sides */
  vec2 origin = mod(size, uCell) * 0.5;
  vec2 q = p - origin;
  float aa = 0.7 / uPxScale;

  float row = floor(q.y / uCell + 0.5);
  float column = floor(q.x / uCell + 0.5);
  float offH = q.y - row * uCell;
  float offV = q.x - column * uCell;
  float dotX = floor(q.x / uDot + 0.5) * uDot;
  float dotY = floor(q.y / uDot + 0.5) * uDot;
  vec2 dH = vec2(q.x - dotX, offH);
  vec2 dV = vec2(offV, q.y - dotY);

  float reach = uDotRadius * (1.0 + uDotBloom) + aa;
  float glowReach = uGlowWidth * 3.0;
  vec3 light = vec3(0.0);
  float dotMask = 0.0;

  /* Dots take the light at their centre so they switch on one after another; the spill takes it
     at the pixel so it slides smoothly underneath */
  if (abs(offH) < max(reach, glowReach)) {
    if (length(dH) < reach) {
      vec4 tr = trainAt(0.0, row, dotX + origin.x);
      float r = uDotRadius * (1.0 + uDotBloom * tr.a);
      float m = 1.0 - smoothstep(r - aa, r + aa, length(dH));
      dotMask = max(dotMask, m);
      light += m * tr.rgb * uIntensity;
    }
    if (uGlow > 0.0) {
      vec4 tr = trainAt(0.0, row, p.x);
      light += tr.rgb * uGlow * 0.3 * exp(-0.5 * offH * offH / (uGlowWidth * uGlowWidth));
    }
  }
  if (abs(offV) < max(reach, glowReach)) {
    if (length(dV) < reach) {
      vec4 tr = trainAt(1.0, column, dotY + origin.y);
      float r = uDotRadius * (1.0 + uDotBloom * tr.a);
      float m = 1.0 - smoothstep(r - aa, r + aa, length(dV));
      dotMask = max(dotMask, m);
      light += m * tr.rgb * uIntensity;
    }
    if (uGlow > 0.0) {
      vec4 tr = trainAt(1.0, column, p.y);
      light += tr.rgb * uGlow * 0.3 * exp(-0.5 * offV * offV / (uGlowWidth * uGlowWidth));
    }
  }

  col = mix(col, uDotColor, dotMask * uDotOpacity);
  col += light;
  col = col / (1.0 + max(col - 1.0, 0.0));
  col += (hash21(gl_FragCoord.xy + fract(t) * 17.0) - 0.5) * uGrain * (2.0 / 255.0);
  outColor = vec4(col, 1.0);
}
`

const UNIFORMS = [
  'uRes',
  'uPxScale',
  'uTime',
  'uBase',
  'uBaseLight',
  'uHighlight',
  'uHighlightAmount',
  'uBgScale',
  'uBgDrift',
  'uVignette',
  'uCell',
  'uDot',
  'uDotRadius',
  'uDotColor',
  'uDotOpacity',
  'uDotBloom',
  'uLight',
  'uLight2',
  'uAccent',
  'uIntensity',
  'uTrainLength',
  'uTrainLead',
  'uRowTrain',
  'uColTrain',
  'uRowCount',
  'uColCount',
  'uGlow',
  'uGlowWidth',
  'uGrain',
]

export class PerforationRenderer {
  private readonly gl: WebGL2RenderingContext
  private readonly prog: WebGLProgram
  private readonly loc: Record<string, WebGLUniformLocation | null> = {}
  private readonly schedule = new TrainSchedule()
  private w = 0
  private h = 0
  private pxScale = 1

  constructor(canvas: HTMLCanvasElement) {
    const gl = createVisualizerContext(canvas)
    this.gl = gl
    this.prog = buildProgram(gl, FULLSCREEN_VERT, FRAG)
    for (const name of UNIFORMS) this.loc[name] = gl.getUniformLocation(this.prog, name)
  }

  // Backing store size, and how many backing pixels make up one CSS pixel
  resize(w: number, h: number, pxScale: number): void {
    this.w = w
    this.h = h
    this.pxScale = pxScale
    this.gl.canvas.width = w
    this.gl.canvas.height = h
  }

  render(timeSec: number, params: PerforationParams): void {
    const { gl, loc } = this
    if (this.w === 0 || this.h === 0) return

    const cell = Math.max(8, params.cellSize)
    const dotsPerCell = Math.max(1, Math.round(cell / Math.max(2, params.dotSpacing)))
    const time = timeSec * params.speed
    const lines = this.schedule.update(time, this.w / this.pxScale, this.h / this.pxScale, cell, params)

    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.viewport(0, 0, this.w, this.h)
    gl.useProgram(this.prog)
    gl.uniform2f(loc.uRes, this.w, this.h)
    gl.uniform1f(loc.uPxScale, this.pxScale)
    gl.uniform1f(loc.uTime, time)
    gl.uniform3fv(loc.uBase, hexToRgb(params.base))
    gl.uniform3fv(loc.uBaseLight, hexToRgb(params.baseLight))
    gl.uniform3fv(loc.uHighlight, hexToRgb(params.highlight))
    gl.uniform1f(loc.uHighlightAmount, params.highlightAmount)
    gl.uniform1f(loc.uBgScale, params.bgScale)
    gl.uniform1f(loc.uBgDrift, params.bgDrift)
    gl.uniform1f(loc.uVignette, params.vignette)
    gl.uniform1f(loc.uCell, cell)
    gl.uniform1f(loc.uDot, cell / dotsPerCell)
    gl.uniform1f(loc.uDotRadius, params.dotRadius)
    gl.uniform3fv(loc.uDotColor, hexToRgb(params.dotColor))
    gl.uniform1f(loc.uDotOpacity, params.dotOpacity)
    gl.uniform1f(loc.uDotBloom, params.dotBloom)
    gl.uniform3fv(loc.uLight, hexToRgb(params.lightColor))
    gl.uniform3fv(loc.uLight2, hexToRgb(params.lightColor2))
    gl.uniform3fv(loc.uAccent, hexToRgb(params.accentColor))
    gl.uniform1f(loc.uIntensity, params.intensity)
    gl.uniform1f(loc.uTrainLength, params.trainLength)
    gl.uniform1f(loc.uTrainLead, params.trainLead)
    gl.uniform4fv(loc.uRowTrain, this.schedule.rowData)
    gl.uniform4fv(loc.uColTrain, this.schedule.colData)
    gl.uniform1i(loc.uRowCount, lines.rows)
    gl.uniform1i(loc.uColCount, lines.cols)
    gl.uniform1f(loc.uGlow, params.glow)
    gl.uniform1f(loc.uGlowWidth, Math.max(0.5, params.glowWidth))
    gl.uniform1f(loc.uGrain, params.grain)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }

  dispose(): void {
    this.gl.deleteProgram(this.prog)
  }
}
