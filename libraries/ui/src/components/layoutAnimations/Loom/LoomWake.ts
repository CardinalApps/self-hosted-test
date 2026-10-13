import {
  FULLSCREEN_VERT,
  RenderTarget,
  buildProgram,
  createRenderTarget,
  destroyRenderTarget,
} from '../../visualizers/visualizerCore/glUtils'

/* Where the pointer is, in CSS pixels from the canvas's top-left corner, and whether it is pressed */
export interface WakePointer {
  x: number
  y: number
  down: boolean
}

export interface WakeParams {
  /* Strength of the wake, 0..1; 0 turns it off */
  wake: number
  /* Half-width of the hull dragged through the paint, in CSS pixels */
  wakeSize: number
  /* Seconds for the wake to heal to about a third */
  wakeFade: number
}

/* One simulation cell covers this many CSS pixels each way; the water is soft, so a coarse grid is plenty */
const CELL_CSS = 4

/* The water steps at a fixed rate whatever the frame rate, so ripples travel at the same speed everywhere */
const STEP_HZ = 60

/* How long after the last drag the water keeps simulating before it is wiped and left idle */
const LINGER_SEC = 6

/* A height-field water simulation (the classic two-buffer wave equation) plus a wake channel. Dragging
   presses a hull through the surface along the pointer's path, which sends ripples outward, and leaves a
   wake that spreads a little and heals over a few seconds. Texel: r = height, g = previous height,
   b = wake. */
const SIM_FRAG = `#version 300 es
precision highp float;
uniform sampler2D uPrev;
uniform vec2 uA;
uniform vec2 uB;
uniform float uRadius;
uniform float uForce;
uniform float uDamp;
uniform float uWakeKeep;
out vec4 outColor;

float segmentDist(vec2 p, vec2 a, vec2 b) {
  vec2 ab = b - a;
  float k = clamp(dot(p - a, ab) / max(dot(ab, ab), 1e-4), 0.0, 1.0);
  return length(p - a - ab * k);
}

void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  ivec2 hi = textureSize(uPrev, 0) - 1;
  vec4 c = texelFetch(uPrev, p, 0);
  vec4 n = texelFetch(uPrev, clamp(p + ivec2(0, 1), ivec2(0), hi), 0);
  vec4 s = texelFetch(uPrev, clamp(p - ivec2(0, 1), ivec2(0), hi), 0);
  vec4 e = texelFetch(uPrev, clamp(p + ivec2(1, 0), ivec2(0), hi), 0);
  vec4 w = texelFetch(uPrev, clamp(p - ivec2(1, 0), ivec2(0), hi), 0);

  float h = ((n.r + s.r + e.r + w.r) * 0.5 - c.g) * uDamp;
  /* the wake creeps outward a little as it heals, the way a boat's wake widens behind it */
  float wake = mix(c.b, 0.25 * (n.b + s.b + e.b + w.b), 0.3) * uWakeKeep;

  if (uForce > 0.0) {
    float d = segmentDist(gl_FragCoord.xy, uA, uB);
    float hull = 1.0 - smoothstep(0.0, uRadius, d);
    hull *= hull;
    /* the hull holds the surface down where it passes, rather than kicking it, which keeps the water stable */
    h = mix(h, -uForce, hull);
    wake = max(wake, hull * uForce);
  }
  outColor = vec4(h, c.r, wake, 1.0);
}`

export class LoomWake {
  private readonly gl: WebGL2RenderingContext
  private readonly prog: WebGLProgram
  private readonly loc: Record<string, WebGLUniformLocation | null> = {}
  /* the simulation needs signed heights, so it only runs where float targets can be drawn to */
  private readonly supported: boolean
  private targets: [RenderTarget, RenderTarget] | null = null
  private current = 0
  private simW = 0
  private simH = 0
  private lastT = -1
  private acc = 0
  private activeUntil = -1
  private prev: WakePointer | null = null

  constructor(gl: WebGL2RenderingContext) {
    this.gl = gl
    this.supported = gl.getExtension('EXT_color_buffer_float') !== null
    this.prog = buildProgram(gl, FULLSCREEN_VERT, SIM_FRAG)
    for (const name of ['uPrev', 'uA', 'uB', 'uRadius', 'uForce', 'uDamp', 'uWakeKeep']) {
      this.loc[name] = gl.getUniformLocation(this.prog, name)
    }
  }

  resize(w: number, h: number, pxScale: number): void {
    this.destroyTargets()
    this.simW = Math.max(1, Math.ceil(w / pxScale / CELL_CSS))
    this.simH = Math.max(1, Math.ceil(h / pxScale / CELL_CSS))
  }

  /* The water's current state, valid after update() returned true */
  get texture(): WebGLTexture | null {
    return this.targets ? this.targets[this.current].tex : null
  }

  /* Advances the water to time t and returns whether there is anything on it to draw */
  update(t: number, pointer: WakePointer | null, params: WakeParams): boolean {
    const dt = this.lastT < 0 ? 0 : Math.min(0.1, Math.max(0, t - this.lastT))
    this.lastT = t
    if (!this.supported || params.wake <= 0) {
      this.prev = null
      this.destroyTargets()
      return false
    }

    const { gl } = this
    let segment: [number, number, number, number] | null = null
    let force = 0
    if (pointer?.down) {
      const from = this.prev?.down ? this.prev : pointer
      /* sim cells count up from the bottom, like gl_FragCoord */
      segment = [
        from.x / CELL_CSS,
        this.simH - from.y / CELL_CSS,
        pointer.x / CELL_CSS,
        this.simH - pointer.y / CELL_CSS,
      ]
      /* a fast hull throws a bigger wake than one barely moving */
      const travelled = Math.hypot(pointer.x - from.x, pointer.y - from.y)
      force = params.wake * Math.min(1, 0.3 + travelled / 40)
      this.activeUntil = t + LINGER_SEC
    }
    this.prev = pointer ? { ...pointer } : null

    if (t > this.activeUntil) {
      this.destroyTargets()
      return false
    }
    if (!this.targets) {
      this.targets = [
        createRenderTarget(gl, this.simW, this.simH, true),
        createRenderTarget(gl, this.simW, this.simH, true),
      ]
      this.current = 0
      this.acc = 0
    }

    this.acc += dt
    const steps = Math.min(4, Math.floor(this.acc * STEP_HZ))
    this.acc -= steps / STEP_HZ
    if (steps === 0) return true

    const l = this.loc
    gl.useProgram(this.prog)
    gl.viewport(0, 0, this.simW, this.simH)
    gl.uniform1f(l.uRadius, Math.max(1, params.wakeSize / CELL_CSS))
    gl.uniform1f(l.uDamp, 0.985)
    gl.uniform1f(l.uWakeKeep, Math.exp(-1 / (STEP_HZ * Math.max(0.1, params.wakeFade))))
    gl.uniform1f(l.uForce, force)
    if (segment) {
      gl.uniform2f(l.uA, segment[0], segment[1])
      gl.uniform2f(l.uB, segment[2], segment[3])
    }
    gl.activeTexture(gl.TEXTURE0)
    gl.uniform1i(l.uPrev, 0)
    for (let i = 0; i < steps; i++) {
      const src = this.targets[this.current]
      const dst = this.targets[1 - this.current]
      gl.bindFramebuffer(gl.FRAMEBUFFER, dst.fbo)
      gl.bindTexture(gl.TEXTURE_2D, src.tex)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      this.current = 1 - this.current
    }
    return true
  }

  private destroyTargets(): void {
    if (!this.targets) return
    destroyRenderTarget(this.gl, this.targets[0])
    destroyRenderTarget(this.gl, this.targets[1])
    this.targets = null
  }

  dispose(): void {
    this.destroyTargets()
    this.gl.deleteProgram(this.prog)
  }
}
