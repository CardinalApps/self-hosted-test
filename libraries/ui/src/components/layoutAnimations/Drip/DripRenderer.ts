import {
  FULLSCREEN_VERT,
  RenderTarget,
  buildProgram,
  createRenderTarget,
  destroyRenderTarget,
  hexToRgb,
} from '../../visualizers/visualizerCore/glUtils'
import { glitchAt } from '../Loom/LoomGlitch'
import { PAINT_NOISE, PAINT_PALETTE, PAINT_WASH } from '../paintGlsl'
import { CAPSULE_FLOATS, MAX_CAPSULES, MAX_HEM_SAMPLES } from './dripScene'
import type { HeroRect } from './paintMask'

const MAX_COLORS = 12

export interface DripParams {
  /* The paint colours, in the same cycle order as the Loom above them */
  colors: string[]
  /* Seconds for the palette to move along by one colour */
  colorStep: number
  /* Size of the wash features the paint's colour is taken from: match the Loom's */
  fieldScale: number
  /* Domain warp of that wash: match the Loom's */
  warp: number
  /* Drips on the page per 1000 CSS pixels of width */
  density: number
  /* Multiplies every drip's thickness */
  thickness: number
  /* Seconds a drip's paint stays, on average, after it stops moving and before it thins away */
  linger: number
  /* Wet highlight on the paint, 0..1 */
  gloss: number
  /* How hard the paint glitches, 0..1; 0 turns the glitch off */
  glitch: number
  /* Average seconds between glitch bursts */
  glitchEvery: number
  /* Share of the glitched patches that show the mesh, 0..1 */
  glitchMesh: number
  /* Largest glitched patch, in CSS pixels either way */
  glitchPatch: number
  /* Size of a mesh cell in CSS pixels */
  glitchMeshCell: number
}

/* How far either side of a stroke's edge its distance is recorded, in CSS pixels; it has to reach past
   the fillet where strokes meet the curtain */
const RANGE_CSS = 32

/* The paint's coverage is worked out at this fraction of the canvas resolution; it is smooth, so the
   upscale costs nothing visible */
const FIELD_SCALE = 0.5

/* Every stroke as a quad around its capsule, writing each pixel's distance from the capsule's edge,
   mapped so that MAX blending keeps the nearest: the union of the capsules, with no bulge where they join */
const FIELD_VERT = `#version 300 es
layout(location = 0) in vec4 aSeg;
layout(location = 1) in vec2 aRad;
uniform vec2 uView;
uniform float uRange;
out vec2 vP;
flat out vec4 vSeg;
flat out vec2 vRad;
const vec2 CORNERS[6] = vec2[6](vec2(0.0, 0.0), vec2(1.0, 0.0), vec2(0.0, 1.0), vec2(0.0, 1.0), vec2(1.0, 0.0), vec2(1.0, 1.0));
void main() {
  float reach = max(aRad.x, aRad.y) + uRange;
  vec2 lo = min(aSeg.xy, aSeg.zw) - reach;
  vec2 hi = max(aSeg.xy, aSeg.zw) + reach;
  vec2 p = mix(lo, hi, CORNERS[gl_VertexID]);
  vP = p;
  vSeg = aSeg;
  vRad = aRad;
  vec2 clip = p / uView * 2.0 - 1.0;
  gl_Position = vec4(clip.x, -clip.y, 0.0, 1.0);
}`

const FIELD_FRAG = `#version 300 es
precision highp float;
in vec2 vP;
flat in vec4 vSeg;
flat in vec2 vRad;
uniform float uRange;
out vec4 outColor;
void main() {
  vec2 a = vSeg.xy;
  vec2 ba = vSeg.zw - a;
  float k = clamp(dot(vP - a, ba) / max(dot(ba, ba), 1e-4), 0.0, 1.0);
  float d = length(vP - a - ba * k) - mix(vRad.x, vRad.y, k);
  outColor = vec4(clamp(0.5 - d / (2.0 * uRange), 0.0, 1.0), 0.0, 0.0, 1.0);
}`

/* The strokes and the curtain melted together into paint: its colour continues the hero's wash down the
   page, its edge is rounded and catches the light, and glitch patches laid out in page space ride the
   scroll with it */
const PAINT_FRAG = `#version 300 es
precision highp float;
uniform sampler2D uField;
uniform vec2 uRes;
uniform float uPxScale;
uniform float uRange;
uniform float uTop;
uniform vec4 uHero;
uniform float uTime;
uniform vec3 uColors[${MAX_COLORS}];
uniform int uColorCount;
uniform float uColorRate;
uniform float uFieldScale;
uniform float uWarp;
uniform float uGloss;
uniform float uAmount;
uniform float uSeed;
uniform float uLayoutSeed;
uniform float uMeshShare;
uniform float uPatchMax;
uniform float uMeshCell;
uniform highp sampler2D uHem;
uniform int uHemCount;
uniform float uHemStep;
out vec4 outColor;
${PAINT_NOISE}
${PAINT_PALETTE}
${PAINT_WASH}

/* How far the paint creeps up over the top of the ledge */
const float WET_ABOVE = 4.0;
/* Size of the droop where a stream leaves the curtain, so it never meets it at a corner */
const float FILLET = 30.0;
/* How deep the rounded edge of the paint is; past it the paint is flat on top */
const float BEAD = 9.0;

vec2 toPage(vec2 px) {
  return vec2(px.x, uRes.y - px.y) / uPxScale + vec2(0.0, uTop);
}

float hemAt(float x) {
  float u = clamp(x / uHemStep, 0.0, float(uHemCount - 1));
  int i = min(int(floor(u)), uHemCount - 2);
  return mix(texelFetch(uHem, ivec2(i, 0), 0).r, texelFetch(uHem, ivec2(i + 1, 0), 0).r, u - float(i));
}

/* Signed distance to the curtain over the ledge, negative inside: a sheet from just above the ledge down
   to its hem, the vertical distance corrected for the hem's slope so steep sides stay crisp */
float curtainDist(vec2 page) {
  float ledge = uHero.y + uHero.w;
  if (page.y < ledge - 60.0 || page.y > ledge + 700.0) return uRange;
  float hem = ledge + hemAt(page.x);
  float slope = (hemAt(page.x + 2.0) - hemAt(page.x - 2.0)) / 4.0;
  float d = max((page.y - hem) / sqrt(1.0 + slope * slope), ledge - WET_ABOVE - page.y);
  return clamp(d, -uRange, uRange);
}

float strokesDist(vec2 page) {
  vec2 c = (page - vec2(0.0, uTop)) * uPxScale;
  return (0.5 - texture(uField, vec2(c.x, uRes.y - c.y) / uRes).r) * 2.0 * uRange;
}

/* min() that melts the two shapes together over k pixels instead of meeting at a crease */
float smin(float a, float b, float k) {
  float h = max(k - abs(a - b), 0.0) / k;
  return min(a, b) - h * h * k * 0.25;
}

float paintDist(vec2 page) {
  return smin(strokesDist(page), curtainDist(page), FILLET);
}

/* The paint's cross-section: rising from its edge over BEAD pixels, flat on top */
float paintHeight(vec2 page) {
  float t = clamp(-paintDist(page) / BEAD, 0.0, 1.0);
  return 1.0 - (1.0 - t) * (1.0 - t);
}

/* The hero's wash carried on below it: at the ledge the paint is the colour of the swirl it spilled from */
vec3 paintColor(vec2 page) {
  float hx = (page.x - uHero.x) / uHero.z;
  /* below the ledge the wash is stretched out ever further, so a drip keeps roughly the colour it left
     with instead of striping through the palette on its way down */
  float below = max(0.0, page.y - uHero.y - uHero.w);
  float hy = page.y < uHero.y + uHero.w ? (uHero.y + uHero.w - page.y) / uHero.w : -0.5 * log(1.0 + below / 450.0);
  vec2 p = vec2(hx * uHero.z / uHero.w, hy) * uFieldScale;
  float f = washField(p, uTime, uWarp);
  /* the thick paint at the ledge is marbled, its colours still folding into each other as it creeps over */
  float marble = (fbm(page * 0.008 + vec2(uTime * 0.03, -uTime * 0.02)) - 0.5) * 0.4 * exp(-below / 110.0);
  vec3 c = palette(f * 1.1 + hx * 0.12 + uTime * uColorRate + marble);
  /* far down the page the paint is heavier, and a little deeper in colour */
  float depth = clamp((page.y - uHero.y - uHero.w) / 2200.0, 0.0, 1.0);
  return mix(c, c * c * 1.2, 0.35 * depth);
}

void main() {
  vec2 page = toPage(gl_FragCoord.xy);
  vec2 at = page;
  bool meshed = false;
  bool bare = false;

  if (uAmount > 0.0) {
    vec2 id = floor(page / uPatchMax);
    if (cellHash(id, uLayoutSeed) < uAmount * 0.4) {
      vec2 size = uPatchMax * mix(vec2(0.25), vec2(1.0), vec2(cellHash(id, uLayoutSeed + 1.0), cellHash(id, uLayoutSeed + 2.0)));
      vec2 lo = id * uPatchMax + (uPatchMax - size) * vec2(cellHash(id, uLayoutSeed + 3.0), cellHash(id, uLayoutSeed + 4.0));
      if (all(greaterThanEqual(page, lo)) && all(lessThan(page, lo + size))) {
        float mode = cellHash(id, uLayoutSeed + 5.0);
        float roll = cellHash(id, uSeed + 7.0);
        if (mode < uMeshShare) {
          meshed = true;
          bare = roll < 0.45;
        } else if (mode < 0.5 + 0.5 * uMeshShare) {
          /* torn: thin slices slide sideways by different amounts */
          float slice = floor((page.y - lo.y) / mix(3.0, 12.0, roll));
          at.x += (cellHash(vec2(slice, id.x), uSeed) - 0.5) * 40.0;
        } else {
          float blk = mix(4.0, 12.0, roll);
          at = (floor((page - lo) / blk) + 0.5) * blk + lo;
        }
      }
    }
  }

  float d = paintDist(at);
  float aa = 0.75 / uPxScale;
  float alpha = smoothstep(aa, -aa, d);
  if (alpha <= 0.0) {
    outColor = vec4(0.0);
    return;
  }

  /* the slope of the cross-section lights the rounded rim like a bead of wet paint */
  float gx = paintHeight(at + vec2(1.0, 0.0)) - paintHeight(at - vec2(1.0, 0.0));
  float gy = paintHeight(at + vec2(0.0, 1.0)) - paintHeight(at - vec2(0.0, 1.0));
  vec3 n = normalize(vec3(-gx * 2.5, gy * 2.5, 1.0));
  vec3 light = normalize(vec3(-0.45, 0.65, 0.6));
  float diffuse = max(dot(n, light), 0.0);
  float spec = pow(max(dot(reflect(-light, n), vec3(0.0, 0.0, 1.0)), 0.0), 36.0);

  /* A meshed patch is flat-shaded, each triangle taking the colour at its centre. paintColor is called only
     once: a second call doubles the shader, and on Mesa's Intel driver a shader that large hangs the GPU when
     it is next built from the driver's cache, which is every remount or reload. */
  vec2 cell = page / uMeshCell;
  vec2 inCell = fract(cell);
  vec2 middle = (floor(cell) + (inCell.x > inCell.y ? vec2(2.0, 1.0) : vec2(1.0, 2.0)) / 3.0) * uMeshCell;
  vec3 base = paintColor(meshed ? middle : at);
  vec3 col = base * (0.8 + 0.3 * diffuse);
  col *= mix(0.72, 1.0, smoothstep(0.0, 1.6, -d));
  col += spec * uGloss * 0.7;

  if (meshed) {
    /* the paint shows the triangle mesh it is simulated on, in matrix green on black */
    vec2 w = page / uMeshCell;
    vec3 e = vec3(w.x, w.y, w.x - w.y);
    vec3 d = abs(fract(e - 0.5) - 0.5) * uMeshCell * uPxScale * vec3(1.0, 1.0, 0.7071);
    float wire = 1.0 - clamp(min(min(d.x, d.y), d.z) - 0.35 * uPxScale, 0.0, 1.0);
    vec3 flat_ = floor(base * 6.0 + 0.5) / 6.0;
    vec3 green = vec3(0.0, 0.6, 0.16);
    col = bare ? vec3(0.01, 0.03, 0.015) : green * (0.05 + 0.3 * dot(flat_, vec3(0.299, 0.587, 0.114)));
    col = mix(col, green * 0.8, min(1.0, wire * 1.2));
  }

  outColor = vec4(col * alpha, alpha);
}`

/* Two passes: every visible stroke into a half-resolution coverage field, then the field into paint over
   a transparent canvas */
export class DripRenderer {
  private readonly gl: WebGL2RenderingContext
  private readonly fieldProg: WebGLProgram
  private readonly paintProg: WebGLProgram
  private readonly fieldLoc: Record<string, WebGLUniformLocation | null> = {}
  private readonly paintLoc: Record<string, WebGLUniformLocation | null> = {}
  private readonly vao: WebGLVertexArrayObject
  private readonly buffer: WebGLBuffer
  private readonly hemTex: WebGLTexture
  private readonly colorBuf = new Float32Array(MAX_COLORS * 3)
  private field: RenderTarget | null = null
  private fieldW = 0
  private fieldH = 0
  private w = 0
  private h = 0
  private pxScale = 1

  constructor(canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', {
      alpha: true,
      premultipliedAlpha: true,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: 'high-performance',
    })
    if (!gl) throw new Error('WebGL2 is not available')
    this.gl = gl
    this.fieldProg = buildProgram(gl, FIELD_VERT, FIELD_FRAG)
    this.paintProg = buildProgram(gl, FULLSCREEN_VERT, PAINT_FRAG)
    for (const name of ['uView', 'uRange']) this.fieldLoc[name] = gl.getUniformLocation(this.fieldProg, name)
    const paintNames = [
      'uField',
      'uRes',
      'uPxScale',
      'uRange',
      'uTop',
      'uHero',
      'uTime',
      'uColors',
      'uColorCount',
      'uColorRate',
      'uFieldScale',
      'uWarp',
      'uGloss',
      'uAmount',
      'uSeed',
      'uLayoutSeed',
      'uMeshShare',
      'uPatchMax',
      'uMeshCell',
      'uHem',
      'uHemCount',
      'uHemStep',
    ]
    for (const name of paintNames) this.paintLoc[name] = gl.getUniformLocation(this.paintProg, name)

    this.vao = gl.createVertexArray() as WebGLVertexArrayObject
    this.buffer = gl.createBuffer() as WebGLBuffer
    gl.bindVertexArray(this.vao)
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer)
    gl.bufferData(gl.ARRAY_BUFFER, MAX_CAPSULES * CAPSULE_FLOATS * 4, gl.DYNAMIC_DRAW)
    const stride = CAPSULE_FLOATS * 4
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, 4, gl.FLOAT, false, stride, 0)
    gl.vertexAttribDivisor(0, 1)
    gl.enableVertexAttribArray(1)
    gl.vertexAttribPointer(1, 2, gl.FLOAT, false, stride, 16)
    gl.vertexAttribDivisor(1, 1)
    gl.bindVertexArray(null)

    /* float textures can't be filtered everywhere, so the shader blends neighbouring samples itself */
    this.hemTex = gl.createTexture() as WebGLTexture
    gl.bindTexture(gl.TEXTURE_2D, this.hemTex)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, MAX_HEM_SAMPLES, 1, 0, gl.RED, gl.FLOAT, null)
  }

  // Backing store size, and how many backing pixels make up one CSS pixel
  resize(w: number, h: number, pxScale: number): void {
    this.w = w
    this.h = h
    this.pxScale = pxScale
    this.gl.canvas.width = w
    this.gl.canvas.height = h
    destroyRenderTarget(this.gl, this.field)
    this.field = null
  }

  /* Draws the strokes, positioned in CSS pixels from the canvas's corner, and the curtain hanging to the
     given hem, for a canvas whose top sits at `top` in the page root's coordinates */
  render(
    timeSec: number,
    params: DripParams,
    capsules: Float32Array,
    count: number,
    hem: { samples: Float32Array, count: number, step: number },
    top: number,
    hero: HeroRect,
  ): void {
    const { gl, pxScale } = this
    if (this.w === 0 || this.h === 0) return
    if (!this.field) {
      this.fieldW = Math.max(1, Math.round(this.w * FIELD_SCALE))
      this.fieldH = Math.max(1, Math.round(this.h * FIELD_SCALE))
      this.field = createRenderTarget(gl, this.fieldW, this.fieldH, false)
    }

    /* coverage pass */
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.field.fbo)
    gl.viewport(0, 0, this.fieldW, this.fieldH)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)
    if (count > 0) {
      gl.useProgram(this.fieldProg)
      gl.uniform2f(this.fieldLoc.uView, this.w / pxScale, this.h / pxScale)
      gl.uniform1f(this.fieldLoc.uRange, RANGE_CSS)
      gl.bindVertexArray(this.vao)
      gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer)
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, capsules, 0, count * CAPSULE_FLOATS)
      gl.enable(gl.BLEND)
      gl.blendEquation(gl.MAX)
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, count)
      gl.disable(gl.BLEND)
      gl.bindVertexArray(null)
    }

    /* paint pass */
    const colors = params.colors.slice(0, MAX_COLORS)
    const colorCount = Math.max(1, colors.length)
    this.colorBuf.fill(0)
    colors.forEach((hex, i) => {
      const [r, g, b] = hexToRgb(hex)
      this.colorBuf[i * 3] = r
      this.colorBuf[i * 3 + 1] = g
      this.colorBuf[i * 3 + 2] = b
    })
    const glitch = glitchAt(timeSec, params.glitchEvery, params.glitch, params.glitchMesh)

    const pl = this.paintLoc
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.viewport(0, 0, this.w, this.h)
    gl.useProgram(this.paintProg)
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, this.field.tex)
    gl.uniform1i(pl.uField, 0)
    gl.uniform2f(pl.uRes, this.w, this.h)
    gl.uniform1f(pl.uPxScale, pxScale)
    gl.uniform1f(pl.uRange, RANGE_CSS)
    gl.uniform1f(pl.uTop, top)
    gl.uniform4f(pl.uHero, hero.x, hero.y, hero.w, hero.h)
    gl.uniform1f(pl.uTime, timeSec)
    gl.uniform3fv(pl.uColors, this.colorBuf)
    gl.uniform1i(pl.uColorCount, colorCount)
    gl.uniform1f(pl.uColorRate, 1 / (Math.max(0.1, params.colorStep) * colorCount))
    gl.uniform1f(pl.uFieldScale, params.fieldScale)
    gl.uniform1f(pl.uWarp, params.warp)
    gl.uniform1f(pl.uGloss, params.gloss)
    gl.uniform1f(pl.uAmount, glitch?.amount ?? 0)
    gl.uniform1f(pl.uSeed, glitch?.seed ?? 0)
    gl.uniform1f(pl.uLayoutSeed, glitch?.layoutSeed ?? 0)
    gl.uniform1f(pl.uMeshShare, glitch?.mesh ?? 0)
    gl.uniform1f(pl.uPatchMax, Math.max(8, params.glitchPatch))
    gl.uniform1f(pl.uMeshCell, params.glitchMeshCell)
    gl.activeTexture(gl.TEXTURE1)
    gl.bindTexture(gl.TEXTURE_2D, this.hemTex)
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, Math.max(2, hem.count), 1, gl.RED, gl.FLOAT, hem.samples)
    gl.uniform1i(pl.uHem, 1)
    gl.uniform1i(pl.uHemCount, Math.max(2, hem.count))
    gl.uniform1f(pl.uHemStep, hem.step)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }

  dispose(): void {
    destroyRenderTarget(this.gl, this.field)
    this.gl.deleteTexture(this.hemTex)
    this.gl.deleteBuffer(this.buffer)
    this.gl.deleteVertexArray(this.vao)
    this.gl.deleteProgram(this.fieldProg)
    this.gl.deleteProgram(this.paintProg)
  }
}
