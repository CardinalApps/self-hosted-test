import {
  FULLSCREEN_VERT,
  RenderTarget,
  buildProgram,
  createRenderTarget,
  createVisualizerContext,
  destroyRenderTarget,
  hexToRgb,
} from '../../visualizers/visualizerCore/glUtils'
import { GLITCH_FRAG_BODY, glitchAt, glitchSeedsAt } from './LoomGlitch'
import { LoomWake, WakePointer } from './LoomWake'

export const LOOM_MAX_COLORS = 12

export interface LoomParams {
  /* Wash colours, in cycle order */
  colors: string[]
  /* Seconds for the palette to move along by one colour */
  colorStep: number
  /* The colour the wash fades into; usually the page background */
  base: string
  /* Size of the wash features: lower is broader */
  fieldScale: number
  /* How much colour the wash carries, 0..1 */
  fieldStrength: number
  /* Domain warp of the wash, 0..1: higher folds the colours into each other more */
  warp: number
  /* Global time scale */
  speed: number
  /* Rim of light hugging the frame edge, 0..1 */
  frameGlow: number
  /* How much the wash flattens behind the frame so the glass reads cleanly, 0..1 */
  frameCalm: number
  /* Corner radius of the frame in CSS pixels */
  frameRadius: number
  /* Resolution of the colour wash relative to device pixels; the rim always draws at full resolution */
  resolutionScale: number
  /* Film grain, 0..1 */
  grain: number
  /* How hard the paint glitches, 0..1; 0 turns the glitch off */
  glitch: number
  /* Average seconds between glitch bursts */
  glitchEvery: number
  /* Share of the glitched patches that show the mesh under the paint, 0..1 */
  glitchMesh: number
  /* Size of a mesh cell in CSS pixels */
  glitchMeshCell: number
  /* Largest glitched patch, in CSS pixels either way */
  glitchPatch: number
  /* How much a glitched patch covers the paint under it, 0..1; mesh patches always show in full */
  glitchOpacity: number
  /* Strength of the wake a click-and-drag leaves in the paint, 0..1; 0 turns it off */
  wake: number
  /* Half-width of the hull dragged through the paint, in CSS pixels */
  wakeSize: number
  /* Seconds for the wake to heal to about a third */
  wakeFade: number
  /* How far the ripples bend the paint, in CSS pixels */
  wakeRipple: number
  /* Share of the wake's broken bricks that show the mesh, 0..1 */
  wakeMesh: number
  /* Width of a brick in the wake's broken picture, in CSS pixels */
  wakeCell: number
}

/* Frame rectangle in backing-store pixels, y measured upward from the bottom edge like gl_FragCoord */
export interface LoomFrame {
  x0: number
  y0: number
  x1: number
  y1: number
}

const NOISE = `
float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 345.45));
  p += dot(p, p + 34.345);
  return fract(p.x * p.y);
}

float hash11(float x) {
  return fract(sin(x * 12.9898) * 43758.5453);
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

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * vnoise(p);
    p = p * 2.03 + vec2(7.1, 3.3);
    a *= 0.5;
  }
  return v;
}
`

/* Needs uColors and uColorCount declared by the including shader */
const PALETTE = `
/* Smooth cyclic blend through the palette */
vec3 palette(float t) {
  float n = float(uColorCount);
  float x = fract(t) * n;
  int i = int(floor(x)) % uColorCount;
  int j = (i + 1) % uColorCount;
  float f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(uColors[i], uColors[j], f);
}
`

/* Needs uFrame and uFrameRadiusPx declared by the including shader */
const FRAME = `
/* Signed distance to the rounded frame, negative inside */
float frameDist(vec2 p) {
  vec2 c = 0.5 * (uFrame.xy + uFrame.zw);
  vec2 h = 0.5 * (uFrame.zw - uFrame.xy);
  vec2 q = abs(p - c) - h + uFrameRadiusPx;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - uFrameRadiusPx;
}
`

/* Wash pass, at reduced resolution: the classic domain-warped fbm, folded slowly so the colours
   melt into each other, flattened behind the frame so the glass has less to fight */
const WASH_FRAG = `#version 300 es
precision highp float;
uniform vec2 uRes;
uniform float uTime;
uniform float uPxScale;
uniform vec3 uColors[${LOOM_MAX_COLORS}];
uniform int uColorCount;
uniform float uColorRate;
uniform vec3 uBase;
uniform float uFieldScale;
uniform float uFieldStrength;
uniform float uWarp;
uniform vec4 uFrame;
uniform float uFrameRadiusPx;
uniform float uFrameCalm;
out vec4 outColor;
${NOISE}
${PALETTE}
${FRAME}
void main() {
  vec2 px = gl_FragCoord.xy;
  vec2 uv = px / uRes;
  float aspect = uRes.x / uRes.y;
  float t = uTime;
  bool hasFrame = uFrame.z > uFrame.x && uFrame.w > uFrame.y;

  vec2 p = vec2(uv.x * aspect, uv.y) * uFieldScale;
  vec2 q = vec2(
    fbm(p + vec2(0.0, t * 0.05)),
    fbm(p + vec2(5.2, 1.3) - vec2(t * 0.04, 0.0))
  );
  vec2 r = vec2(
    fbm(p + 4.0 * uWarp * q + vec2(1.7, 9.2) + vec2(0.0, t * 0.03)),
    fbm(p + 4.0 * uWarp * q + vec2(8.3, 2.8) - vec2(t * 0.026, 0.0))
  );
  float f = fbm(p + 4.0 * uWarp * r);
  vec3 washColor = palette(f * 1.1 + uv.x * 0.12 + t * uColorRate);
  float washMix = uFieldStrength * smoothstep(0.2, 0.8, f);
  vec3 col = mix(uBase, washColor, washMix);

  if (hasFrame) {
    float fd = frameDist(px);
    float inside = 1.0 - smoothstep(0.0, 60.0 * uPxScale, fd);
    col = mix(col, mix(col, uBase, 0.5), inside * uFrameCalm);
  }
  /* the wash's height rides along in alpha for the glitch's mesh to drape over */
  outColor = vec4(col, f);
}`
/* Present pass, at full resolution over the upscaled wash: the rim of light along the frame, then grain */
const PRESENT_FRAG = `#version 300 es
precision highp float;
uniform sampler2D uWash;
uniform vec2 uRes;
uniform float uTime;
uniform float uPxScale;
uniform vec3 uColors[${LOOM_MAX_COLORS}];
uniform int uColorCount;
uniform float uColorRate;
uniform vec4 uFrame;
uniform float uFrameRadiusPx;
uniform float uFrameGlow;
uniform float uFrameGlowPx;
uniform float uGrain;
uniform sampler2D uSim;
uniform bool uWakeOn;
uniform float uRipplePx;
out vec4 outColor;
${NOISE}
${PALETTE}
${FRAME}
void main() {
  vec2 px = gl_FragCoord.xy;
  vec2 uv = px / uRes;
  float t = uTime;
  bool hasFrame = uFrame.z > uFrame.x && uFrame.w > uFrame.y;

  vec3 col;
  if (uWakeOn) {
    /* the ripples bend the paint like water bends what's under it, and catch the light on their slopes */
    vec2 texel = 1.0 / vec2(textureSize(uSim, 0));
    vec2 slope = vec2(
      texture(uSim, uv + vec2(texel.x, 0.0)).r - texture(uSim, uv - vec2(texel.x, 0.0)).r,
      texture(uSim, uv + vec2(0.0, texel.y)).r - texture(uSim, uv - vec2(0.0, texel.y)).r
    );
    col = texture(uWash, uv + slope * uRipplePx / uRes).rgb;
    float facing = dot(slope, vec2(-0.6, 0.8)) * 4.0;
    col += 0.3 * smoothstep(0.0, 1.0, facing);
    col *= 1.0 - 0.15 * smoothstep(0.0, 1.0, -facing);
  } else {
    col = texture(uWash, uv).rgb;
  }

  /* Rim: light gathers along both sides of the frame edge, with a faint crisp line on the edge itself */
  if (hasFrame) {
    float fd = frameDist(px);
    float rim = exp(-abs(fd) / uFrameGlowPx) * uFrameGlow;
    float edge = smoothstep(1.5 * uPxScale, 0.0, abs(fd)) * uFrameGlow * 0.5;
    vec3 rimColor = palette(uv.x * 0.4 + uv.y * 0.2 + t * uColorRate * 1.5);
    col = mix(col, rimColor, rim * 0.55 + edge);
    col += rimColor * rim * 0.12;
  }

  col += (hash21(px + fract(t)) - 0.5) * uGrain * 0.06;
  outColor = vec4(col, 1.0);
}`

/* Glitch pass: only runs while a burst is on screen, reading the finished picture back */
const GLITCH_FRAG = `#version 300 es
precision highp float;
uniform vec3 uColors[${LOOM_MAX_COLORS}];
uniform int uColorCount;
uniform float uColorRate;
${NOISE}
${PALETTE}
${GLITCH_FRAG_BODY}`
/* The wash is computed at reduced resolution into a texture because it is soft by design, then upscaled
   at full resolution with the rim drawn over it so the rim's crisp edge stays crisp. During a glitch burst
   that last pass draws offscreen instead, and a third pass breaks it up on its way to the canvas. A drag
   does the same while its wake is on the water (see LoomWake). */
export class LoomRenderer {
  private readonly gl: WebGL2RenderingContext
  private readonly washProg: WebGLProgram
  private readonly presentProg: WebGLProgram
  private readonly glitchProg: WebGLProgram
  private readonly washLoc: Record<string, WebGLUniformLocation | null> = {}
  private readonly presentLoc: Record<string, WebGLUniformLocation | null> = {}
  private readonly glitchLoc: Record<string, WebGLUniformLocation | null> = {}
  private readonly wake: LoomWake
  private readonly colorBuf = new Float32Array(LOOM_MAX_COLORS * 3)
  private wash: RenderTarget | null = null
  private washW = 0
  private washH = 0
  private washScale = 0
  private scene: RenderTarget | null = null
  private w = 0
  private h = 0
  private pxScale = 1

  constructor(canvas: HTMLCanvasElement) {
    const gl = createVisualizerContext(canvas)
    this.gl = gl
    this.washProg = buildProgram(gl, FULLSCREEN_VERT, WASH_FRAG)
    this.presentProg = buildProgram(gl, FULLSCREEN_VERT, PRESENT_FRAG)
    this.glitchProg = buildProgram(gl, FULLSCREEN_VERT, GLITCH_FRAG)
    this.wake = new LoomWake(gl)
    const washNames = [
      'uRes',
      'uTime',
      'uPxScale',
      'uColors',
      'uColorCount',
      'uColorRate',
      'uBase',
      'uFieldScale',
      'uFieldStrength',
      'uWarp',
      'uFrame',
      'uFrameRadiusPx',
      'uFrameCalm',
    ]
    const presentNames = [
      'uWash',
      'uRes',
      'uTime',
      'uPxScale',
      'uColors',
      'uColorCount',
      'uColorRate',
      'uFrame',
      'uFrameRadiusPx',
      'uFrameGlow',
      'uFrameGlowPx',
      'uGrain',
      'uSim',
      'uWakeOn',
      'uRipplePx',
    ]
    const glitchNames = [
      'uScene',
      'uWash',
      'uRes',
      'uPxScale',
      'uTime',
      'uAmount',
      'uSeed',
      'uLayoutSeed',
      'uMeshShare',
      'uMeshCell',
      'uPatchMax',
      'uOpacity',
      'uColors',
      'uColorCount',
      'uColorRate',
      'uSim',
      'uWakeOn',
      'uWakeCell',
      'uWakeMesh',
    ]
    for (const name of washNames) this.washLoc[name] = gl.getUniformLocation(this.washProg, name)
    for (const name of presentNames) this.presentLoc[name] = gl.getUniformLocation(this.presentProg, name)
    for (const name of glitchNames) this.glitchLoc[name] = gl.getUniformLocation(this.glitchProg, name)
  }

  // Backing store size, and how many backing pixels make up one CSS pixel
  resize(w: number, h: number, pxScale: number): void {
    this.w = w
    this.h = h
    this.pxScale = pxScale
    this.gl.canvas.width = w
    this.gl.canvas.height = h
    /* force the offscreen targets to be rebuilt at the new size on the next frame */
    this.washScale = 0
    destroyRenderTarget(this.gl, this.scene)
    this.scene = null
    this.wake.resize(w, h, pxScale)
  }

  private ensureWash(scale: number): void {
    if (this.wash && scale === this.washScale) return
    destroyRenderTarget(this.gl, this.wash)
    this.washScale = scale
    this.washW = Math.max(1, Math.round(this.w * scale))
    this.washH = Math.max(1, Math.round(this.h * scale))
    this.wash = createRenderTarget(this.gl, this.washW, this.washH, false)
  }

  private ensureScene(): RenderTarget {
    if (!this.scene) this.scene = createRenderTarget(this.gl, this.w, this.h, false)
    return this.scene
  }

  render(timeSec: number, params: LoomParams, frame: LoomFrame | null, pointer: WakePointer | null = null): void {
    const { gl, pxScale } = this
    if (this.w === 0 || this.h === 0) return

    const washScale = Math.min(1, Math.max(0.1, params.resolutionScale))
    this.ensureWash(washScale)
    const wash = this.wash as RenderTarget

    const colors = params.colors.slice(0, LOOM_MAX_COLORS)
    const count = Math.max(1, colors.length)
    this.colorBuf.fill(0)
    colors.forEach((hex, i) => {
      const [r, g, b] = hexToRgb(hex)
      this.colorBuf[i * 3] = r
      this.colorBuf[i * 3 + 1] = g
      this.colorBuf[i * 3 + 2] = b
    })
    const [br, bg, bb] = hexToRgb(params.base)
    const time = timeSec * params.speed
    const f = frame ?? { x0: 0, y0: 0, x1: 0, y1: 0 }
    /* palette phase in cycles per second: one colour every colorStep seconds */
    const colorRate = 1 / (Math.max(0.1, params.colorStep) * count)

    /* wash pass */
    const wl = this.washLoc
    gl.bindFramebuffer(gl.FRAMEBUFFER, wash.fbo)
    gl.viewport(0, 0, this.washW, this.washH)
    gl.useProgram(this.washProg)
    gl.uniform2f(wl.uRes, this.washW, this.washH)
    gl.uniform1f(wl.uTime, time)
    gl.uniform1f(wl.uPxScale, pxScale * washScale)
    gl.uniform3fv(wl.uColors, this.colorBuf)
    gl.uniform1i(wl.uColorCount, count)
    gl.uniform1f(wl.uColorRate, colorRate)
    gl.uniform3f(wl.uBase, br, bg, bb)
    gl.uniform1f(wl.uFieldScale, params.fieldScale)
    gl.uniform1f(wl.uFieldStrength, params.fieldStrength)
    gl.uniform1f(wl.uWarp, params.warp)
    gl.uniform4f(wl.uFrame, f.x0 * washScale, f.y0 * washScale, f.x1 * washScale, f.y1 * washScale)
    gl.uniform1f(wl.uFrameRadiusPx, params.frameRadius * pxScale * washScale)
    gl.uniform1f(wl.uFrameCalm, params.frameCalm)
    gl.drawArrays(gl.TRIANGLES, 0, 3)

    /* the glitch runs on the scene clock, not the speed-scaled one, so slowing the paint never slows the
       glitch's stutter */
    const glitch = glitchAt(timeSec, params.glitchEvery, params.glitch, params.glitchMesh)
    const wakeOn = this.wake.update(timeSec, pointer, params)
    const simTex = wakeOn ? this.wake.texture : null
    const scene = glitch || simTex ? this.ensureScene() : null

    /* present pass over the upscaled wash */
    const pl = this.presentLoc
    gl.bindFramebuffer(gl.FRAMEBUFFER, scene ? scene.fbo : null)
    gl.viewport(0, 0, this.w, this.h)
    gl.useProgram(this.presentProg)
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, wash.tex)
    gl.uniform1i(pl.uWash, 0)
    if (simTex) {
      gl.activeTexture(gl.TEXTURE1)
      gl.bindTexture(gl.TEXTURE_2D, simTex)
      gl.uniform1i(pl.uSim, 1)
    }
    gl.uniform1i(pl.uWakeOn, simTex ? 1 : 0)
    gl.uniform1f(pl.uRipplePx, params.wakeRipple * pxScale)
    gl.uniform2f(pl.uRes, this.w, this.h)
    gl.uniform1f(pl.uTime, time)
    gl.uniform1f(pl.uPxScale, pxScale)
    gl.uniform3fv(pl.uColors, this.colorBuf)
    gl.uniform1i(pl.uColorCount, count)
    gl.uniform1f(pl.uColorRate, colorRate)
    gl.uniform4f(pl.uFrame, f.x0, f.y0, f.x1, f.y1)
    gl.uniform1f(pl.uFrameRadiusPx, params.frameRadius * pxScale)
    gl.uniform1f(pl.uFrameGlow, params.frameGlow)
    gl.uniform1f(pl.uFrameGlowPx, 48 * pxScale)
    gl.uniform1f(pl.uGrain, params.grain)
    gl.drawArrays(gl.TRIANGLES, 0, 3)

    if (!scene) return
    const g = glitch ?? { amount: 0, mesh: 0, ...glitchSeedsAt(timeSec) }

    const xl = this.glitchLoc
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.useProgram(this.glitchProg)
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, scene.tex)
    gl.uniform1i(xl.uScene, 0)
    gl.activeTexture(gl.TEXTURE1)
    gl.bindTexture(gl.TEXTURE_2D, wash.tex)
    gl.uniform1i(xl.uWash, 1)
    if (simTex) {
      gl.activeTexture(gl.TEXTURE2)
      gl.bindTexture(gl.TEXTURE_2D, simTex)
      gl.uniform1i(xl.uSim, 2)
    }
    gl.uniform1i(xl.uWakeOn, simTex ? 1 : 0)
    gl.uniform1f(xl.uWakeCell, params.wakeCell)
    gl.uniform1f(xl.uWakeMesh, params.wakeMesh)
    gl.uniform2f(xl.uRes, this.w, this.h)
    gl.uniform1f(xl.uPxScale, pxScale)
    gl.uniform1f(xl.uTime, time)
    gl.uniform1f(xl.uAmount, g.amount)
    gl.uniform1f(xl.uSeed, g.seed)
    gl.uniform1f(xl.uLayoutSeed, g.layoutSeed)
    gl.uniform1f(xl.uMeshShare, g.mesh)
    gl.uniform1f(xl.uMeshCell, params.glitchMeshCell)
    gl.uniform1f(xl.uPatchMax, Math.max(8, params.glitchPatch))
    gl.uniform1f(xl.uOpacity, params.glitchOpacity)
    gl.uniform3fv(xl.uColors, this.colorBuf)
    gl.uniform1i(xl.uColorCount, count)
    gl.uniform1f(xl.uColorRate, colorRate)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }

  dispose(): void {
    destroyRenderTarget(this.gl, this.wash)
    destroyRenderTarget(this.gl, this.scene)
    this.wake.dispose()
    this.gl.deleteProgram(this.washProg)
    this.gl.deleteProgram(this.presentProg)
    this.gl.deleteProgram(this.glitchProg)
  }
}
