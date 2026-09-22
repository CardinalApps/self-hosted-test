import {
  FULLSCREEN_VERT,
  RenderTarget,
  buildProgram,
  createRenderTarget,
  createVisualizerContext,
  destroyRenderTarget,
  hexToRgb,
} from '../../visualizers/visualizerCore/glUtils'

export const LOOM_MAX_COLORS = 12
export const LOOM_MAX_THREADS = 8

export interface LoomParams {
  /* Thread and wash colours, in cycle order (1-6) */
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
  threadCount: number
  /* Vertical swing of each thread as a fraction of the canvas height */
  threadAmp: number
  /* Waviness along the thread */
  threadFreq: number
  /* Core half-width in CSS pixels */
  threadWidth: number
  /* Halo size and strength, 0..1 */
  glow: number
  threadOpacity: number
  /* Travelling glints along the threads, 0..1 */
  electric: number
  /* How far above and below the frame's height the threads roam across the middle, as a fraction of the height */
  spread: number
  /* How strongly the threads bundle toward the frame's height at the screen edges, 0..1 */
  gather: number
  /* Fraction of the width, from each edge, over which the bundle fans out */
  gatherWidth: number
  /* Thickness of the bundle at the edge, as a fraction of the height */
  gatherSpread: number
  /* Global time scale */
  speed: number
  /* Rim of light hugging the frame edge, 0..1 */
  frameGlow: number
  /* How far the threads are bent out from behind the frame, in CSS pixels */
  frameRepel: number
  /* How much the wash flattens behind the frame so the glass reads cleanly, 0..1 */
  frameCalm: number
  /* Corner radius of the frame in CSS pixels */
  frameRadius: number
  /* Resolution of the colour wash relative to device pixels; the threads always draw at full resolution */
  resolutionScale: number
  /* Film grain, 0..1 */
  grain: number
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

/* max(0, v) with the corner rounded off over roughly k units */
float softplus(float v, float k) {
  return v > 20.0 * k ? v : k * log(1.0 + exp(v / k));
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
  outColor = vec4(col, 1.0);
}`

/* Geometry pass: one texel per column per thread holding everything about the thread at that
   column, which is all of it except the distance from a pixel to the curve. The noise that shapes
   the threads therefore runs once per column rather than once per pixel. Each float is stored bit
   for bit in unsigned integer textures, which WebGL2 can always render to, unlike float textures. */
const GEOM_FRAG = `#version 300 es
precision highp float;
precision highp int;
uniform vec2 uRes;
uniform float uTime;
uniform float uThreadAmp;
uniform float uThreadFreq;
uniform float uElectric;
uniform float uSpread;
uniform float uGather;
uniform float uGatherWidth;
uniform float uGatherSpread;
uniform vec4 uFrame;
uniform float uFrameRepelPx;
uniform vec3 uColors[${LOOM_MAX_COLORS}];
uniform int uColorCount;
uniform float uColorRate;
uniform int uThreadCount;
layout(location = 0) out uvec4 outGeom;
layout(location = 1) out uvec4 outColor;
${NOISE}
${PALETTE}
/* A thread's height (0..1) at column x, bent clear of the frame when it would pass behind it */
float threadY(float x, float seed, float baseY, bool hasFrame) {
  /* every thread gets its own swing and waviness so no two move alike */
  float amp = uThreadAmp * (0.6 + 0.9 * hash11(seed + 2.0));
  float freq = uThreadFreq * (0.7 + 0.6 * hash11(seed + 3.0));
  float wave = (fbm(vec2(x * freq + seed, uTime * 0.07 + seed * 0.37)) - 0.5) * 2.0 * amp;

  /* Toward either screen edge the threads are drawn into a loose bundle at the frame's height,
     like the strands of a cable, and let go of it across the middle. Each strand keeps its own
     place in the bundle and a wind-blown wobble, so they gather without ever fusing. The fan-out
     is fitted to the margin beside the frame, so a thread has finished leaving the bundle by the
     time it reaches the frame's edge; on a narrow screen it may shrink to half its size and no
     further, and a thread then simply passes behind the glass */
  float anchor = hasFrame ? 0.5 * (uFrame.y + uFrame.w) / uRes.y : 0.5;
  float strand = (hash11(seed + 5.0) - 0.5) * 2.0 * uGatherSpread;
  float wobble = (fbm(vec2(x * 1.5 + seed * 2.0, uTime * 0.09 + seed)) - 0.5) * uGatherSpread * 1.2;
  float fan = max(uGatherWidth, 0.001);
  if (hasFrame) {
    float margin = min(uFrame.x, uRes.x - uFrame.z) / uRes.x;
    fan = clamp(margin, 0.5 * fan, fan);
  }
  float edge = 1.0 - smoothstep(0.0, fan, min(x, 1.0 - x));
  edge = edge * edge * (3.0 - 2.0 * edge);
  float pull = edge * uGather;

  /* The frame is cleared at the thread's resting height, before the bundle pulls it in, so its one
     journey from the bundle to its place clear of the frame is the fan-out itself: there is no second
     bend at the frame's edge to meet the first at an angle. The sway is added afterwards, so a thread
     pushed clear of the frame still undulates instead of flattening into a ruled edge. */
  float rest = baseY;
  float sway = mix(wave, wobble, pull);
  if (hasFrame) {
    float Y = baseY * uRes.y;
    float k = max(uFrameRepelPx * 0.5, 1.0);
    float up = softplus((uFrame.w + uFrameRepelPx) - Y, k);
    float down = softplus(Y - (uFrame.y - uFrameRepelPx), k);
    /* which way a thread bends is decided by its resting height, not the wave, so it can never flip
       sides mid-thread and tear; a thread resting near the centre splits the difference and stays calm */
    float cy = 0.5 * (uFrame.y + uFrame.w);
    float side = clamp((Y - cy) / (0.2 * (uFrame.w - uFrame.y)), -1.0, 1.0);
    rest += mix(-down, up, side * 0.5 + 0.5) / uRes.y;
    /* close to the frame the sway is eased off a little, never flattened, so the thread keeps
       undulating as it passes the edge; the easing spans the whole fan, since a big wave damped
       over a short run would itself put a kink beside the frame */
    float X = x * uRes.x;
    float outside = max(max(uFrame.x - X, X - uFrame.z), 0.0);
    sway *= mix(0.7, 1.0, smoothstep(0.0, fan * uRes.x, outside));
  }
  return mix(rest, anchor + strand, pull) + sway;
}

void main() {
  /* the texel's column is the pixel column it describes, so x lands on the same pixel centre the
     thread pass sees; the row is the thread */
  float x = gl_FragCoord.x / uRes.x;
  float fi = float(int(gl_FragCoord.y));
  float seed = fi * 7.31 + 3.0;
  float t = uTime;
  bool hasFrame = uFrame.z > uFrame.x && uFrame.w > uFrame.y;
  float anchor = hasFrame ? 0.5 * (uFrame.y + uFrame.w) / uRes.y : 0.5;
  float ex = 2.0 / uRes.x;

  /* resting heights are scattered around the frame's height rather than evenly spaced, and each
     wanders on its own clock, so threads drift past and over one another instead of holding formation */
  float baseY = anchor + (hash11(seed * 1.7) - 0.5) * 2.0 * uSpread
    + 0.08 * sin(t * (0.04 + 0.03 * hash11(seed + 4.0)) + seed);
  float y0 = threadY(x, seed, baseY, hasFrame);
  float y1 = threadY(x + ex, seed, baseY, hasFrame);
  float Y0 = y0 * uRes.y;
  float Y1 = y1 * uRes.y;
  float slope = (Y1 - Y0) / (ex * uRes.x);
  /* how much a vertical pixel distance overstates the true distance to a sloping curve */
  float foreshorten = sqrt(1.0 + min(slope * slope, 64.0));

  /* the thread breathes along its length so it never reads as a uniform stroke */
  float breath = 0.55 + 0.45 * fbm(vec2(x * 2.5 + seed, t * 0.12));
  /* a single glint travels each thread on its own schedule, some left to right and some the other way */
  float rate = 0.045 + 0.03 * hash11(seed);
  float dir = hash11(seed + 6.0) < 0.5 ? 1.0 : -1.0;
  float pos = fract(dir * t * rate + hash11(seed + 1.0));
  float dx = abs(x - pos);
  dx = min(dx, 1.0 - dx);
  float glint = exp(-dx * dx * 900.0) * uElectric;

  vec3 threadColor = palette(fi / float(uThreadCount) + x * 0.15 + t * uColorRate * 0.75);
  /* deepen the thread colour a touch so it still reads against a wash built from the same palette */
  threadColor = mix(threadColor, threadColor * threadColor, 0.35);

  outGeom = uvec4(floatBitsToUint(Y0), floatBitsToUint(foreshorten), floatBitsToUint(breath), floatBitsToUint(glint));
  outColor = uvec4(floatBitsToUint(threadColor), 0u);
}`

/* Thread pass, at full resolution over the upscaled wash: slope-corrected distance to each
   curve with true sub-pixel coverage, alpha-blended body plus additive glints, then the rim */
const THREAD_FRAG = `#version 300 es
precision highp float;
precision highp int;
uniform sampler2D uWash;
uniform highp usampler2D uGeom;
uniform highp usampler2D uGeomColor;
uniform vec2 uRes;
uniform float uTime;
uniform float uPxScale;
uniform vec3 uColors[${LOOM_MAX_COLORS}];
uniform int uColorCount;
uniform float uColorRate;
uniform int uThreadCount;
uniform float uThreadWidthPx;
uniform float uGlowPx;
uniform float uGlowGain;
uniform float uThreadOpacity;
uniform vec4 uFrame;
uniform float uFrameRadiusPx;
uniform float uFrameGlow;
uniform float uFrameGlowPx;
uniform float uGrain;
out vec4 outColor;
${NOISE}
${PALETTE}
${FRAME}
void main() {
  vec2 px = gl_FragCoord.xy;
  vec2 uv = px / uRes;
  float t = uTime;
  bool hasFrame = uFrame.z > uFrame.x && uFrame.w > uFrame.y;
  float fd = hasFrame ? frameDist(px) : 1e5;

  vec3 col = texture(uWash, uv).rgb;

  int column = int(px.x);
  vec3 spark = vec3(0.0);
  for (int i = 0; i < ${LOOM_MAX_THREADS}; i++) {
    if (i >= uThreadCount) break;
    uvec4 g = texelFetch(uGeom, ivec2(column, i), 0);
    float Y0 = uintBitsToFloat(g.x);
    float foreshorten = uintBitsToFloat(g.y);
    float breath = uintBitsToFloat(g.z);
    float glint = uintBitsToFloat(g.w);
    float d = abs(px.y - Y0) / foreshorten;

    /* coverage of a stroke uThreadWidthPx wide over this pixel: a hairline lands as a faint
       partial pixel rather than a fattened one */
    float core = clamp(uThreadWidthPx - d + 0.5, 0.0, 1.0);
    float halo = exp(-d / uGlowPx) * uGlowGain;

    vec3 threadColor = uintBitsToFloat(texelFetch(uGeomColor, ivec2(column, i), 0).xyz);
    float alpha = clamp(core * 0.9 + halo, 0.0, 1.0) * uThreadOpacity * breath;
    col = mix(col, threadColor, alpha);
    spark += threadColor * (core + halo * 0.6) * glint;
  }

  /* Rim: light gathers along both sides of the frame edge, with a faint crisp line on the edge itself */
  if (hasFrame) {
    float rim = exp(-abs(fd) / uFrameGlowPx) * uFrameGlow;
    float edge = smoothstep(1.5 * uPxScale, 0.0, abs(fd)) * uFrameGlow * 0.5;
    vec3 rimColor = palette(uv.x * 0.4 + uv.y * 0.2 + t * uColorRate * 1.5);
    col = mix(col, rimColor, rim * 0.55 + edge);
    spark += rimColor * rim * 0.12;
  }

  col += spark;
  col += (hash21(px + fract(t)) - 0.5) * uGrain * 0.06;
  outColor = vec4(col, 1.0);
}`

/* Three passes. The thread geometry is computed per column into a narrow texture, since nothing
   about a thread but its distance from the pixel varies down a column. The wash is computed at
   reduced resolution into a texture because it is soft by design. The threads and rim are then drawn
   at full resolution over the upscaled wash so a hairline stays a hairline. */
export class LoomRenderer {
  private readonly gl: WebGL2RenderingContext
  private readonly geomProg: WebGLProgram
  private readonly washProg: WebGLProgram
  private readonly threadProg: WebGLProgram
  private readonly geomLoc: Record<string, WebGLUniformLocation | null> = {}
  private readonly washLoc: Record<string, WebGLUniformLocation | null> = {}
  private readonly threadLoc: Record<string, WebGLUniformLocation | null> = {}
  private readonly colorBuf = new Float32Array(LOOM_MAX_COLORS * 3)
  private geom: { fbo: WebGLFramebuffer, tex: WebGLTexture, colorTex: WebGLTexture } | null = null
  private geomW = 0
  private wash: RenderTarget | null = null
  private washW = 0
  private washH = 0
  private washScale = 0
  private w = 0
  private h = 0
  private pxScale = 1

  constructor(canvas: HTMLCanvasElement) {
    const gl = createVisualizerContext(canvas)
    this.gl = gl
    this.geomProg = buildProgram(gl, FULLSCREEN_VERT, GEOM_FRAG)
    this.washProg = buildProgram(gl, FULLSCREEN_VERT, WASH_FRAG)
    this.threadProg = buildProgram(gl, FULLSCREEN_VERT, THREAD_FRAG)
    const geomNames = [
      'uRes',
      'uTime',
      'uThreadAmp',
      'uThreadFreq',
      'uElectric',
      'uSpread',
      'uGather',
      'uGatherWidth',
      'uGatherSpread',
      'uFrame',
      'uFrameRepelPx',
      'uColors',
      'uColorCount',
      'uColorRate',
      'uThreadCount',
    ]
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
    const threadNames = [
      'uWash',
      'uGeom',
      'uGeomColor',
      'uRes',
      'uTime',
      'uPxScale',
      'uColors',
      'uColorCount',
      'uColorRate',
      'uThreadCount',
      'uThreadWidthPx',
      'uGlowPx',
      'uGlowGain',
      'uThreadOpacity',
      'uFrame',
      'uFrameRadiusPx',
      'uFrameGlow',
      'uFrameGlowPx',
      'uGrain',
    ]
    for (const name of geomNames) this.geomLoc[name] = gl.getUniformLocation(this.geomProg, name)
    for (const name of washNames) this.washLoc[name] = gl.getUniformLocation(this.washProg, name)
    for (const name of threadNames) this.threadLoc[name] = gl.getUniformLocation(this.threadProg, name)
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
    this.geomW = 0
  }

  // Integer textures must be fetched unfiltered
  private createGeomTexture(): WebGLTexture {
    const { gl } = this
    const tex = gl.createTexture() as WebGLTexture
    gl.bindTexture(gl.TEXTURE_2D, tex)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32UI, this.w, LOOM_MAX_THREADS, 0, gl.RGBA_INTEGER, gl.UNSIGNED_INT, null)
    return tex
  }

  // One texel per canvas column per thread, written as two attachments: geometry and colour
  private ensureGeom(): void {
    if (this.geom && this.geomW === this.w) return
    const { gl } = this
    this.destroyGeom()
    this.geomW = this.w
    const tex = this.createGeomTexture()
    const colorTex = this.createGeomTexture()
    const fbo = gl.createFramebuffer() as WebGLFramebuffer
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, colorTex, 0)
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1])
    this.geom = { fbo, tex, colorTex }
  }

  private destroyGeom(): void {
    if (!this.geom) return
    this.gl.deleteTexture(this.geom.tex)
    this.gl.deleteTexture(this.geom.colorTex)
    this.gl.deleteFramebuffer(this.geom.fbo)
    this.geom = null
  }

  private ensureWash(scale: number): void {
    if (this.wash && scale === this.washScale) return
    destroyRenderTarget(this.gl, this.wash)
    this.washScale = scale
    this.washW = Math.max(1, Math.round(this.w * scale))
    this.washH = Math.max(1, Math.round(this.h * scale))
    this.wash = createRenderTarget(this.gl, this.washW, this.washH, false)
  }

  render(timeSec: number, params: LoomParams, frame: LoomFrame | null): void {
    const { gl, pxScale } = this
    if (this.w === 0 || this.h === 0) return

    this.ensureGeom()
    const geom = this.geom as NonNullable<typeof this.geom>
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
    const threadCount = Math.min(LOOM_MAX_THREADS, Math.max(0, Math.round(params.threadCount)))
    /* palette phase in cycles per second: one colour every colorStep seconds */
    const colorRate = 1 / (Math.max(0.1, params.colorStep) * count)

    /* geometry pass */
    const gl_ = this.geomLoc
    gl.bindFramebuffer(gl.FRAMEBUFFER, geom.fbo)
    gl.viewport(0, 0, this.w, LOOM_MAX_THREADS)
    gl.useProgram(this.geomProg)
    gl.uniform2f(gl_.uRes, this.w, this.h)
    gl.uniform1f(gl_.uTime, time)
    gl.uniform1f(gl_.uThreadAmp, params.threadAmp)
    gl.uniform1f(gl_.uThreadFreq, params.threadFreq)
    gl.uniform1f(gl_.uElectric, params.electric)
    gl.uniform1f(gl_.uSpread, params.spread)
    gl.uniform1f(gl_.uGather, params.gather)
    gl.uniform1f(gl_.uGatherWidth, params.gatherWidth)
    gl.uniform1f(gl_.uGatherSpread, params.gatherSpread)
    gl.uniform4f(gl_.uFrame, f.x0, f.y0, f.x1, f.y1)
    gl.uniform1f(gl_.uFrameRepelPx, params.frameRepel * pxScale)
    gl.uniform3fv(gl_.uColors, this.colorBuf)
    gl.uniform1i(gl_.uColorCount, count)
    gl.uniform1f(gl_.uColorRate, colorRate)
    gl.uniform1i(gl_.uThreadCount, threadCount)
    gl.drawArrays(gl.TRIANGLES, 0, 3)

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

    /* thread pass over the upscaled wash */
    const tl = this.threadLoc
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.viewport(0, 0, this.w, this.h)
    gl.useProgram(this.threadProg)
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, wash.tex)
    gl.uniform1i(tl.uWash, 0)
    gl.activeTexture(gl.TEXTURE1)
    gl.bindTexture(gl.TEXTURE_2D, geom.tex)
    gl.uniform1i(tl.uGeom, 1)
    gl.activeTexture(gl.TEXTURE2)
    gl.bindTexture(gl.TEXTURE_2D, geom.colorTex)
    gl.uniform1i(tl.uGeomColor, 2)
    gl.uniform2f(tl.uRes, this.w, this.h)
    gl.uniform1f(tl.uTime, time)
    gl.uniform1f(tl.uPxScale, pxScale)
    gl.uniform3fv(tl.uColors, this.colorBuf)
    gl.uniform1i(tl.uColorCount, count)
    gl.uniform1f(tl.uColorRate, colorRate)
    gl.uniform1i(tl.uThreadCount, threadCount)
    gl.uniform1f(tl.uThreadWidthPx, params.threadWidth * pxScale)
    gl.uniform1f(tl.uGlowPx, (6 + 70 * params.glow) * pxScale)
    gl.uniform1f(tl.uGlowGain, 0.15 + 0.6 * params.glow)
    gl.uniform1f(tl.uThreadOpacity, params.threadOpacity)
    gl.uniform4f(tl.uFrame, f.x0, f.y0, f.x1, f.y1)
    gl.uniform1f(tl.uFrameRadiusPx, params.frameRadius * pxScale)
    gl.uniform1f(tl.uFrameGlow, params.frameGlow)
    gl.uniform1f(tl.uFrameGlowPx, 48 * pxScale)
    gl.uniform1f(tl.uGrain, params.grain)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }

  dispose(): void {
    this.destroyGeom()
    destroyRenderTarget(this.gl, this.wash)
    this.gl.deleteProgram(this.geomProg)
    this.gl.deleteProgram(this.washProg)
    this.gl.deleteProgram(this.threadProg)
  }
}
