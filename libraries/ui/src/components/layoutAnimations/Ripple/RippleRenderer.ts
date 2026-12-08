import {
  FULLSCREEN_VERT,
  RenderTarget,
  buildProgram,
  createRenderTarget,
  createVisualizerContext,
  destroyRenderTarget,
  hexToRgb,
} from '../../visualizers/visualizerCore/glUtils'

import { Drop, dropsBetween } from './drops'

export interface RippleParams {
  /* The black glass at rest */
  base: string
  /* The soft studio light the glass reflects, up and to one side */
  keyColor: string
  /* A second, smaller light on the other side */
  rimColor: string
  /* Drops a minute that land on the beat */
  bpm: number
  /* Chance a beat brings a drop, 0..1 */
  beatChance: number
  /* Drops a second that fall between the beats, like rain */
  rain: number
  /* Seconds from the first lone drop to the full rhythm */
  warmup: number
  /* Where most drops land, as fractions of the width and height */
  centerX: number
  centerY: number
  /* How far from that point they scatter, as a fraction of the height */
  spread: number
  /* Radius of the dent a drop makes, as a fraction of the height */
  dropSize: number
  /* How hard a drop hits */
  dropForce: number
  /* How fast waves travel across the liquid, 0.1..0.7 */
  waveSpeed: number
  /* How quickly the liquid settles back to still, 0..1 */
  calm: number
  /* Surface tension, 0..1: how far a drop's single dent opens into a train of crests */
  dispersion: number
  /* Simulation cells per canvas height; more is finer detail and more work */
  detail: number
  /* How steeply the surface tilts for a given wave; it decides how far the reflections swing */
  relief: number
  /* Brightness of the reflected lights */
  reflection: number
  /* Direction of the key light around the screen, in degrees (90 is above) */
  keyAngle: number
  /* How far off to the side the key light hangs; further means a drop has to tilt the glass more to catch it */
  keyTilt: number
  /* Size of the key light's softbox */
  keySize: number
  rimAngle: number
  rimTilt: number
  /* A dim dome of light that gives every slope a faint sheen, 0..1 */
  sheen: number
  vignette: number
  /* Global time scale */
  speed: number
  /* Dither against banding in the black, 0..1 */
  grain: number
}

/* Most drops handed to one simulation step */
const MAX_STEP_DROPS = 8

/* Simulation steps a second; the waves' speed is set per step, so this fixes how fast they look */
const STEP_RATE = 60

/* A first frame far into the clock (reduced motion, or a late mount) catches up at most this many steps */
const MAX_CATCH_UP = 600

/* One step of the wave equation on a grid of heights and velocities: each cell is pulled toward its neighbours'
   average, so dents spread out as rings that cross, interfere and bounce off the edges of the pane */
const SIM_FRAG = `#version 300 es
precision highp float;
#define MAX_STEP_DROPS ${MAX_STEP_DROPS}
uniform sampler2D uState;
uniform vec2 uTexel;
uniform float uAspect;
uniform float uC2;
uniform float uFriction;
uniform float uDispersion;
uniform vec4 uDrops[MAX_STEP_DROPS];
uniform int uDropCount;
out vec4 outColor;

void main() {
  vec2 uv = gl_FragCoord.xy * uTexel;
  vec2 s = texture(uState, uv).rg;
  vec2 tx = vec2(uTexel.x, 0.0);
  vec2 ty = vec2(0.0, uTexel.y);
  vec2 sum2 = texture(uState, uv + tx).rg + texture(uState, uv - tx).rg + texture(uState, uv + ty).rg
    + texture(uState, uv - ty).rg;
  float sum = sum2.r;
  float diag = texture(uState, uv + tx + ty).r + texture(uState, uv - tx + ty).r + texture(uState, uv + tx - ty).r
    + texture(uState, uv - tx - ty).r;
  float far = texture(uState, uv + 2.0 * tx).r + texture(uState, uv - 2.0 * tx).r + texture(uState, uv + 2.0 * ty).r
    + texture(uState, uv - 2.0 * ty).r;
  /* Surface tension: short ripples outrun long ones, so a single dent opens into a train of crests rather than one
     ring */
  float biharmonic = 20.0 * s.r - 8.0 * sum + 2.0 * diag + far;
  float v = s.g + (sum - 4.0 * s.r) * uC2 - biharmonic * uDispersion;
  // A touch of viscosity evens out the velocity between neighbours, so no grid-sized jitter survives
  v = mix(v, sum2.g * 0.25, 0.08) * (1.0 - uFriction);
  float h = (s.r + v) * 0.9995;

  vec2 p = vec2(uv.x * uAspect, 1.0 - uv.y);
  for (int i = 0; i < MAX_STEP_DROPS; i++) {
    if (i >= uDropCount) break;
    vec4 d = uDrops[i];
    vec2 q = p - d.xy;
    v -= d.w * exp(-dot(q, q) / (d.z * d.z));
  }
  outColor = vec4(h, v, 0.0, 1.0);
}
`

/* The glass: black at rest, seen only by what its tilted surface reflects. Two softbox lights hang off to the sides,
   out of view of a flat pane, so the waves swing their reflections across it, stretched and pinched by the slopes */
const SHADE_FRAG = `#version 300 es
precision highp float;
uniform sampler2D uState;
uniform vec2 uSimTexel;
uniform vec2 uRes;
uniform float uTime;
uniform float uRelief;
uniform vec3 uBase;
uniform vec3 uKeyColor;
uniform vec3 uRimColor;
uniform vec3 uKeyDir;
uniform vec3 uRimDir;
uniform float uKeySize;
uniform float uReflection;
uniform float uSheen;
uniform float uVignette;
uniform float uGrain;
out vec4 outColor;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 345.45));
  p += dot(p, p + 34.345);
  return fract(p.x * p.y);
}

// A soft-edged rectangular softbox seen along direction R, centred on direction L
float softbox(vec3 R, vec3 L, float w, float h) {
  vec3 U = normalize(cross(vec3(0.0, 0.0, 1.0), L) + vec3(1e-4, 0.0, 0.0));
  vec3 W = cross(L, U);
  float facing = dot(R, L);
  if (facing <= 0.0) return 0.0;
  vec2 q = vec2(dot(R, U), dot(R, W)) / facing;
  vec2 edge = smoothstep(vec2(w, h), vec2(w, h) * 0.6, abs(q));
  return edge.x * edge.y;
}

void main() {
  vec2 uv = gl_FragCoord.xy / uRes;
  float hl = texture(uState, uv - vec2(uSimTexel.x, 0.0)).r;
  float hr = texture(uState, uv + vec2(uSimTexel.x, 0.0)).r;
  float hd = texture(uState, uv - vec2(0.0, uSimTexel.y)).r;
  float hu = texture(uState, uv + vec2(0.0, uSimTexel.y)).r;
  vec3 n = normalize(vec3(-(hr - hl) * uRelief, -(hu - hd) * uRelief, 1.0));
  vec3 R = reflect(vec3(0.0, 0.0, -1.0), n);

  float fresnel = 0.04 + 0.96 * pow(1.0 - n.z, 5.0);
  vec3 env = uKeyColor * softbox(R, uKeyDir, uKeySize * 1.8, uKeySize * 0.5) * 30.0
    + uRimColor * softbox(R, uRimDir, uKeySize * 0.6, uKeySize * 0.6) * 18.0
    + mix(uRimColor, uKeyColor, 0.5) * uSheen * smoothstep(0.0, 0.25, 1.0 - R.z) * 4.0;
  vec3 light = env * fresnel * uReflection;
  vec3 col = uBase + (1.0 - exp(-light));

  vec2 vc = uv - 0.5;
  col *= 1.0 - uVignette * dot(vc, vc) * 1.6;
  col += (hash21(gl_FragCoord.xy + fract(uTime) * 17.0) - 0.5) * uGrain * (2.0 / 255.0);
  outColor = vec4(col, 1.0);
}
`

const SIM_UNIFORMS = ['uState', 'uTexel', 'uAspect', 'uC2', 'uFriction', 'uDispersion', 'uDrops', 'uDropCount']
const SHADE_UNIFORMS = [
  'uState',
  'uSimTexel',
  'uRes',
  'uTime',
  'uRelief',
  'uBase',
  'uKeyColor',
  'uRimColor',
  'uKeyDir',
  'uRimDir',
  'uKeySize',
  'uReflection',
  'uSheen',
  'uVignette',
  'uGrain',
]

// A light hanging `tilt` (0..1, as a fraction of a right angle) off the screen's axis, toward `angle` degrees
const lightDir = (angle: number, tilt: number): [number, number, number] => {
  const a = (angle * Math.PI) / 180
  const t = Math.min(Math.max(tilt, 0), 0.95) * (Math.PI / 2)
  return [Math.cos(a) * Math.sin(t), Math.sin(a) * Math.sin(t), Math.cos(t)]
}

export class RippleRenderer {
  private readonly gl: WebGL2RenderingContext
  private readonly simProg: WebGLProgram
  private readonly shadeProg: WebGLProgram
  private readonly simLoc: Record<string, WebGLUniformLocation | null> = {}
  private readonly shadeLoc: Record<string, WebGLUniformLocation | null> = {}
  private readonly dropBuf = new Float32Array(MAX_STEP_DROPS * 4)
  private state: [RenderTarget, RenderTarget] | null = null
  private simW = 0
  private simH = 0
  private simTime = -1
  private w = 0
  private h = 0

  constructor(canvas: HTMLCanvasElement) {
    const gl = createVisualizerContext(canvas)
    /* The heights need more precision than 8 bits; without float targets the caller falls back to a still image */
    if (!gl.getExtension('EXT_color_buffer_float')) {
      throw new Error('Float render targets are not available')
    }
    this.gl = gl
    this.simProg = buildProgram(gl, FULLSCREEN_VERT, SIM_FRAG)
    this.shadeProg = buildProgram(gl, FULLSCREEN_VERT, SHADE_FRAG)
    for (const name of SIM_UNIFORMS) this.simLoc[name] = gl.getUniformLocation(this.simProg, name)
    for (const name of SHADE_UNIFORMS) this.shadeLoc[name] = gl.getUniformLocation(this.shadeProg, name)
  }

  resize(w: number, h: number): void {
    this.w = w
    this.h = h
    this.gl.canvas.width = w
    this.gl.canvas.height = h
  }

  // A still pane of the given size; a new size starts the liquid over
  private ensureState(detail: number): void {
    const simH = Math.round(Math.min(Math.max(detail, 64), 1024))
    const simW = Math.max(1, Math.round(simH * (this.w / this.h)))
    if (this.state && simW === this.simW && simH === this.simH) return
    this.destroyState()
    this.simW = simW
    this.simH = simH
    this.state = [createRenderTarget(this.gl, simW, simH, true), createRenderTarget(this.gl, simW, simH, true)]
  }

  private destroyState(): void {
    if (!this.state) return
    destroyRenderTarget(this.gl, this.state[0])
    destroyRenderTarget(this.gl, this.state[1])
    this.state = null
  }

  private step(drops: Drop[], params: RippleParams): void {
    const { gl, simLoc: loc } = this
    const state = this.state as [RenderTarget, RenderTarget]
    const count = Math.min(drops.length, MAX_STEP_DROPS)
    const radius = Math.max(0.002, params.dropSize)
    for (let i = 0; i < count; i++) {
      this.dropBuf[i * 4] = drops[i].x
      this.dropBuf[i * 4 + 1] = drops[i].y
      this.dropBuf[i * 4 + 2] = radius * (0.7 + 0.5 * drops[i].strength)
      this.dropBuf[i * 4 + 3] = drops[i].strength * params.dropForce * 0.25
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, state[1].fbo)
    gl.viewport(0, 0, this.simW, this.simH)
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, state[0].tex)
    gl.uniform1i(loc.uState, 0)
    gl.uniform2f(loc.uTexel, 1 / this.simW, 1 / this.simH)
    gl.uniform1f(loc.uAspect, this.simW / this.simH)
    const c = Math.min(Math.max(params.waveSpeed, 0.05), 0.7)
    gl.uniform1f(loc.uC2, c * c)
    gl.uniform1f(loc.uFriction, Math.min(Math.max(params.calm, 0), 1) * 0.05)
    gl.uniform1f(loc.uDispersion, Math.min(Math.max(params.dispersion, 0), 1) * 0.02)
    gl.uniform4fv(loc.uDrops, this.dropBuf)
    gl.uniform1i(loc.uDropCount, count)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    this.state = [state[1], state[0]]
  }

  render(timeSec: number, params: RippleParams): void {
    const { gl } = this
    if (this.w === 0 || this.h === 0) return

    const time = timeSec * params.speed
    this.ensureState(params.detail)
    gl.useProgram(this.simProg)

    /* The liquid advances in fixed steps, so it behaves the same at any frame rate; drops land in the step they fall
       in */
    if (this.simTime < 0 || time < this.simTime) this.simTime = 0
    const aspect = this.w / this.h
    let steps = Math.floor((time - this.simTime) * STEP_RATE)
    if (steps > MAX_CATCH_UP) {
      this.simTime = time - MAX_CATCH_UP / STEP_RATE
      steps = MAX_CATCH_UP
    }
    for (let i = 0; i < steps; i++) {
      const next = this.simTime + 1 / STEP_RATE
      this.step(dropsBetween(this.simTime, next, aspect, params), params)
      this.simTime = next
    }

    const loc = this.shadeLoc
    const state = this.state as [RenderTarget, RenderTarget]
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.viewport(0, 0, this.w, this.h)
    gl.useProgram(this.shadeProg)
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, state[0].tex)
    gl.uniform1i(loc.uState, 0)
    gl.uniform2f(loc.uSimTexel, 1 / this.simW, 1 / this.simH)
    gl.uniform2f(loc.uRes, this.w, this.h)
    gl.uniform1f(loc.uTime, time)
    gl.uniform1f(loc.uRelief, params.relief * this.simH * 0.05)
    gl.uniform3fv(loc.uBase, hexToRgb(params.base))
    gl.uniform3fv(loc.uKeyColor, hexToRgb(params.keyColor))
    gl.uniform3fv(loc.uRimColor, hexToRgb(params.rimColor))
    gl.uniform3fv(loc.uKeyDir, lightDir(params.keyAngle, params.keyTilt))
    gl.uniform3fv(loc.uRimDir, lightDir(params.rimAngle, params.rimTilt))
    gl.uniform1f(loc.uKeySize, Math.max(0.02, params.keySize))
    gl.uniform1f(loc.uReflection, params.reflection)
    gl.uniform1f(loc.uSheen, params.sheen)
    gl.uniform1f(loc.uVignette, params.vignette)
    gl.uniform1f(loc.uGrain, params.grain)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }

  dispose(): void {
    this.destroyState()
    this.gl.deleteProgram(this.simProg)
    this.gl.deleteProgram(this.shadeProg)
  }
}
