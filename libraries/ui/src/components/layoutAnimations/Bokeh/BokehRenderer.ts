import {
  FULLSCREEN_VERT,
  RenderTarget,
  buildProgram,
  createRenderTarget,
  createTexture,
  createVisualizerContext,
  destroyRenderTarget,
  hexToRgb,
} from '../../visualizers/visualizerCore/glUtils'

import { LIGHT_STRIDE, MAX_LIGHTS, StreetScene } from './streetScene'

export interface BokehParams {
  /* The deep blue-black of the night at the top of the frame */
  base: string
  /* The night blue it lifts into toward the street */
  baseLight: string
  /* Darkening toward the edges, 0..1 */
  vignette: number
  /* Sodium amber, the backbone of the street */
  sodium: string
  gold: string
  /* Warm cream-white, where lights blow out */
  cream: string
  /* Orange, heating toward the signal red */
  orange: string
  signalGreen: string
  /* Pale mint-teal shop lights */
  mint: string
  /* Dim ghost discs */
  olive: string
  brown: string
  mauve: string
  /* The big edgeless glows far behind the focus */
  glowGreen: string
  glowAmber: string
  /* Where the street vanishes, as a share of the width and height */
  vanishX: number
  vanishY: number
  /* Focal length of the camera as a multiple of the frame height: higher is more telephoto */
  focal: number
  /* How fast the camera drifts down the street, in metres per second */
  travel: number
  /* Distance between street lamps in metres; everything else in the street scales with it */
  lampSpacing: number
  /* How many windows are lit, 0..1.5 */
  windowDensity: number
  /* The lamps' reflections in the wet street, 0..2 */
  reflections: number
  /* The big edgeless glows, 0..2 */
  glows: number
  /* Distance to the focus plane in metres; lights around it are crisp points */
  focusDistance: number
  /* Size of the circles of confusion: the depth of field, wider as it grows */
  blur: number
  /* How far the focus breathes nearer now and then, 0..1 */
  breath: number
  /* Seconds between focus breaths */
  breathEvery: number
  /* Radius of a light in sharp focus, in CSS pixels */
  pinSize: number
  /* How much a disc dims as it grows and brightens as it shrinks, 0..2; 2 conserves energy exactly */
  energy: number
  /* The thin brighter edge of each disc, 0..1 */
  rim: number
  /* Faint concentric rings inside the discs, 0..1 */
  ripple: number
  /* Mottled grain and dust specks inside the discs, 0..1 */
  mottle: number
  /* Glow bright discs spill past their edge, 0..2 */
  halation: number
  /* Colour fringing at the disc edges, as a share of the radius */
  fringe: number
  /* Overall exposure of the lights before the filmic tonemap */
  exposure: number
  /* The tail-light red, one pair of which is always on screen */
  accentColor: string
  accentIntensity: number
  /* Global time scale */
  speed: number
  /* Film grain over the whole frame, 0..2 */
  grain: number
  /* How far a disc bobs when the pointer brushes over it; 0 leaves them still */
  chime: number
  /* Radius of the pointer's soft brush, in CSS pixels */
  chimeReach: number
}

/* Each light is one instanced quad around its disc or glow, so a pixel only pays for the lights that
   cover it */
const LIGHT_VERT = `#version 300 es
layout(location = 0) in vec4 aDisc;
layout(location = 1) in vec4 aColour;
layout(location = 2) in vec4 aExtra;
uniform vec2 uSize;
out vec2 vQ;
flat out vec4 vDisc;
flat out vec4 vColour;
flat out vec4 vExtra;

void main() {
  vec2 corner = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1)) * 2.0 - 1.0;
  vQ = corner * aDisc.w;
  vec2 pos = aDisc.xy + vQ;
  gl_Position = vec4(pos.x / uSize.x * 2.0 - 1.0, 1.0 - pos.y / uSize.y * 2.0, 0.0, 1.0);
  vDisc = aDisc;
  vColour = aColour;
  vExtra = aExtra;
}
`

/* Light, added up in linear HDR. A disc is the image of a point of light through the lens: a crisp circle
   with a thin brighter edge, a centre running slightly warmer and brighter, faint concentric rings from the
   aspherical elements, a mottle of dust and grain, a trace of magenta fringe and a halation glow when it is
   bright. A glow is a big edgeless irregular smear of light far behind the focus */
const LIGHT_FRAG = `#version 300 es
precision highp float;
uniform sampler2D uNoise;
uniform float uAA;
uniform float uRim;
uniform float uRipple;
uniform float uMottle;
uniform float uHalation;
uniform float uFringe;
uniform float uScale;
in vec2 vQ;
flat in vec4 vDisc;
flat in vec4 vColour;
flat in vec4 vExtra;
out vec4 outColor;

float noise(vec2 p) {
  return texture(uNoise, p / 256.0).r;
}

void main() {
  vec2 q = vQ;
  float d2 = dot(q, q);
  if (d2 > vDisc.w * vDisc.w) {
    discard;
  }
  float r = vDisc.z;
  float seed = vExtra.y;
  vec3 light;

  if (vExtra.x > 0.5) {
    vec2 n = q / vec2(r, r * vExtra.z);
    float wobble = noise(n * 1.6 + seed * 211.0) * 0.65 + noise(n * 4.0 + seed * 97.0) * 0.35;
    float l = length(n) * (0.75 + 0.5 * wobble);
    light = vColour.rgb * vColour.a * exp(-l * l * 2.4);
  } else {
    float len = sqrt(d2);
    float d = len - r;
    float soft = max(uAA, r * 0.01);
    vec3 cov = 1.0 - smoothstep(-soft, soft, d - vec3(1.0, -0.5, 1.0) * uFringe * r);
    float u = len / max(r, 0.001);
    float surface = smoothstep(5.0, 20.0, r);

    float body = 0.8 + 0.2 * (1.0 - u * u);
    body += uRim * 1.1 * exp(min(d, 0.0) / max(r * 0.03, 0.7)) * surface;
    body *= 1.0 + surface * uRipple * 0.05 * sin(u * (24.0 + 16.0 * seed) + seed * 40.0) * (0.3 + 0.7 * u);
    vec2 m = q / r;
    float mottle = noise(m * 7.0 + seed * 173.0) - 0.5 + 0.5 * (noise(m * 19.0 + seed * 59.0) - 0.5);
    body *= 1.0 + surface * uMottle * 0.35 * mottle;
    float speck = noise(m * 42.0 + seed * 331.0);
    body *= 1.0 - surface * uMottle * 0.45 * smoothstep(0.84, 0.94, speck);
    vec3 warm = mix(vec3(1.0), vec3(1.05, 1.0, 0.88), (1.0 - u * u) * 0.8);

    light = cov * body * warm * vColour.rgb * vColour.a;
    float spill = min(vColour.a, 2.0);
    light += vColour.rgb * uHalation * 0.12 * spill * spill * (1.0 - cov.g) * exp(-max(d, 0.0) / (r * 0.12 + 2.0));
    if (vExtra.w > 0.0) {
      light += vColour.rgb * vExtra.w * (exp(-d2 / 6.0) + 0.4 * exp(-len / 3.0));
    }
  }
  outColor = vec4(light * uScale, 1.0);
}
`

/* The night, the lights over it through a filmic curve so hot overlaps bloom to cream instead of clipping,
   and film grain */
const COMPOSITE_FRAG = `#version 300 es
precision highp float;
uniform sampler2D uLight;
uniform vec2 uRes;
uniform float uTime;
uniform vec3 uBase;
uniform vec3 uBaseLight;
uniform vec2 uVanish;
uniform float uVignette;
uniform float uExposure;
uniform float uGrain;
uniform float uScale;
out vec4 outColor;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 345.45));
  p += dot(p, p + 34.345);
  return fract(p.x * p.y);
}

float filmic(float x) {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}

/* The curve runs on the brightest channel so a lamp keeps its hue as it brightens, rather than sliding toward
   yellow; only hot light, where discs pile up, is let run to cream */
vec3 develop(vec3 c) {
  float m = max(max(c.r, c.g), c.b);
  if (m <= 0.0) {
    return vec3(0.0);
  }
  float f = filmic(m);
  vec3 toned = c * (f / m);
  return mix(toned, f * vec3(1.0, 0.94, 0.82), smoothstep(0.9, 4.0, m) * 0.75);
}

void main() {
  vec2 uv = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uRes;
  vec3 hdr = texelFetch(uLight, ivec2(gl_FragCoord.xy), 0).rgb / uScale;

  /* Deep blue-black, lifting a touch toward the end of the street */
  float lift = exp(-length((uv - uVanish) * vec2(1.0, 1.8)) * 2.2);
  vec3 night = mix(uBase, uBaseLight, clamp(uv.y * 0.6 + lift * 0.8, 0.0, 1.0));
  vec3 col = night + develop(hdr * uExposure);
  vec2 vc = uv - 0.5;
  col *= 1.0 - uVignette * dot(vc, vc) * 1.6;
  col = pow(col, vec3(1.0 / 2.2));

  /* Grain changes 24 times a second, like film, and sits more in the darks than the highlights */
  float frame = floor(uTime * 24.0);
  float g = hash21(gl_FragCoord.xy + frame * 17.13) + hash21(gl_FragCoord.xy * 1.7 + frame * 5.31) - 1.0;
  float lum = dot(col, vec3(0.3, 0.59, 0.11));
  col += g * uGrain * 0.028 * (1.0 - 0.6 * lum);
  outColor = vec4(col, 1.0);
}
`

const LIGHT_UNIFORMS = ['uSize', 'uNoise', 'uAA', 'uRim', 'uRipple', 'uMottle', 'uHalation', 'uFringe', 'uScale']

const COMPOSITE_UNIFORMS = [
  'uLight',
  'uRes',
  'uTime',
  'uBase',
  'uBaseLight',
  'uVanish',
  'uVignette',
  'uExposure',
  'uGrain',
  'uScale',
]

const linear = (hex: string) => hexToRgb(hex).map((c) => Math.pow(c, 2.2))

export class BokehRenderer {
  private readonly gl: WebGL2RenderingContext
  private readonly lightProg: WebGLProgram
  private readonly compositeProg: WebGLProgram
  private readonly vao: WebGLVertexArrayObject
  private readonly buffer: WebGLBuffer
  private readonly noise: WebGLTexture
  private readonly loc: Record<string, WebGLUniformLocation | null> = {}
  private readonly comp: Record<string, WebGLUniformLocation | null> = {}
  private readonly scene = new StreetScene()
  /* Without float render targets the light is stored scaled down in 8 bits, leaving headroom for overlaps */
  private readonly floatTarget: boolean
  private target: RenderTarget | null = null
  private w = 0
  private h = 0
  private pxScale = 1
  private readonly canvas: HTMLCanvasElement
  private readonly onPointerMove = (e: PointerEvent) => {
    const rect = this.canvas.getBoundingClientRect()
    this.scene.pointer = { x: e.clientX - rect.left, y: e.clientY - rect.top }
  }
  private readonly onPointerLeave = () => {
    this.scene.pointer = null
  }

  constructor(canvas: HTMLCanvasElement) {
    const gl = createVisualizerContext(canvas)
    this.gl = gl
    this.canvas = canvas
    canvas.addEventListener('pointermove', this.onPointerMove)
    canvas.addEventListener('pointerleave', this.onPointerLeave)
    this.floatTarget = !!gl.getExtension('EXT_color_buffer_float')
    this.lightProg = buildProgram(gl, LIGHT_VERT, LIGHT_FRAG)
    this.compositeProg = buildProgram(gl, FULLSCREEN_VERT, COMPOSITE_FRAG)
    for (const name of LIGHT_UNIFORMS) this.loc[name] = gl.getUniformLocation(this.lightProg, name)
    for (const name of COMPOSITE_UNIFORMS) this.comp[name] = gl.getUniformLocation(this.compositeProg, name)

    this.vao = gl.createVertexArray() as WebGLVertexArrayObject
    this.buffer = gl.createBuffer() as WebGLBuffer
    gl.bindVertexArray(this.vao)
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer)
    gl.bufferData(gl.ARRAY_BUFFER, MAX_LIGHTS * LIGHT_STRIDE * 4, gl.DYNAMIC_DRAW)
    for (let i = 0; i < 3; i++) {
      gl.enableVertexAttribArray(i)
      gl.vertexAttribPointer(i, 4, gl.FLOAT, false, LIGHT_STRIDE * 4, i * 16)
      gl.vertexAttribDivisor(i, 1)
    }
    gl.bindVertexArray(null)

    /* A tile of random values, filtered and wrapped, is the value noise behind the disc surfaces */
    this.noise = createTexture(gl)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT)
    const values = new Uint8Array(256 * 256)
    let seed = 20260930
    for (let i = 0; i < values.length; i++) {
      seed = (seed * 1664525 + 1013904223) % 4294967296
      values[i] = seed >>> 24
    }
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 256, 256, 0, gl.RED, gl.UNSIGNED_BYTE, values)
  }

  // Backing store size, and how many backing pixels make up one CSS pixel
  resize(w: number, h: number, pxScale: number): void {
    this.w = w
    this.h = h
    this.pxScale = pxScale
    this.gl.canvas.width = w
    this.gl.canvas.height = h
    destroyRenderTarget(this.gl, this.target)
    this.target = createRenderTarget(this.gl, w, h, this.floatTarget)
  }

  render(timeSec: number, params: BokehParams): void {
    const { gl, loc, comp } = this
    if (this.w === 0 || this.h === 0 || !this.target) return

    const time = timeSec * params.speed
    const width = this.w / this.pxScale
    const height = this.h / this.pxScale
    const count = this.scene.update(time, width, height, params)
    const scale = this.floatTarget ? 1 : 0.125

    gl.bindFramebuffer(gl.FRAMEBUFFER, this.target.fbo)
    gl.viewport(0, 0, this.w, this.h)
    gl.clearColor(0, 0, 0, 1)
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE)
    gl.useProgram(this.lightProg)
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, this.noise)
    gl.uniform1i(loc.uNoise, 0)
    gl.uniform2f(loc.uSize, width, height)
    gl.uniform1f(loc.uAA, 0.8 / this.pxScale)
    gl.uniform1f(loc.uRim, params.rim)
    gl.uniform1f(loc.uRipple, params.ripple)
    gl.uniform1f(loc.uMottle, params.mottle)
    gl.uniform1f(loc.uHalation, params.halation)
    gl.uniform1f(loc.uFringe, params.fringe)
    gl.uniform1f(loc.uScale, scale)
    gl.bindVertexArray(this.vao)
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer)
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.scene.data, 0, count * LIGHT_STRIDE)
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count)
    gl.bindVertexArray(null)
    gl.disable(gl.BLEND)

    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.viewport(0, 0, this.w, this.h)
    gl.useProgram(this.compositeProg)
    gl.bindTexture(gl.TEXTURE_2D, this.target.tex)
    gl.uniform1i(comp.uLight, 0)
    gl.uniform2f(comp.uRes, this.w, this.h)
    gl.uniform1f(comp.uTime, time)
    gl.uniform3fv(comp.uBase, linear(params.base))
    gl.uniform3fv(comp.uBaseLight, linear(params.baseLight))
    gl.uniform2f(comp.uVanish, params.vanishX, params.vanishY)
    gl.uniform1f(comp.uVignette, params.vignette)
    gl.uniform1f(comp.uExposure, params.exposure)
    gl.uniform1f(comp.uGrain, params.grain)
    gl.uniform1f(comp.uScale, scale)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }

  dispose(): void {
    const { gl } = this
    this.canvas.removeEventListener('pointermove', this.onPointerMove)
    this.canvas.removeEventListener('pointerleave', this.onPointerLeave)
    gl.deleteProgram(this.lightProg)
    gl.deleteProgram(this.compositeProg)
    gl.deleteBuffer(this.buffer)
    gl.deleteVertexArray(this.vao)
    gl.deleteTexture(this.noise)
    destroyRenderTarget(gl, this.target)
  }
}
