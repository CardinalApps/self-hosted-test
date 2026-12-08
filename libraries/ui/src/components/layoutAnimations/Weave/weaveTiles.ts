/* Draws the tiles that make up a painter's canvas: woven threads lit from the top left, and the broad
   unevenness of the priming laid over them. Each tile wraps seamlessly, and the tiles have sizes that share
   no common factor, so stacked together the pattern never visibly repeats. */

const VERTEX = `
attribute vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
`

const FRAGMENT = `
precision highp float;

uniform vec2 uRes;
uniform float uThreads;
uniform float uSeed;
uniform int uMode;

const float PI = 3.14159265;
const float TAU = 6.2831853;

float hash1(float n) { return fract(sin(n * 12.9898 + uSeed * 78.233) * 43758.5453); }
float hash2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7)) + uSeed * 19.19) * 43758.5453); }

/* A thread drifts sideways a little along its length, in whole cycles across the tile so the tile wraps */
float wander(float k, float t) {
  float a = hash1(k * 3.1 + 1.0);
  float b = hash1(k * 7.7 + 2.0);
  float c1 = 1.0 + floor(a * 3.0);
  float c2 = 5.0 + floor(b * 6.0);
  return 0.045 * sin(TAU * (c1 * t / uThreads + a)) + 0.02 * sin(TAU * (c2 * t / uThreads + b));
}

/* Now and then a thread swells into a slub, a thick run where the yarn was spun unevenly */
float slub(float k, float t) {
  float has = step(0.45, hash1(k * 1.3 + 5.0));
  float at = hash1(k * 2.9 + 6.0) * uThreads;
  float len = 2.0 + hash1(k * 4.1 + 7.0) * 9.0;
  float d = abs(mod(t - at + uThreads * 0.5, uThreads) - uThreads * 0.5);
  return has * (1.0 - smoothstep(0.0, len, d));
}

/* One family of threads: across is measured in threads across them, along in threads along them. A thread
   rides over every other crossing thread and dips under the rest. Gives the height and the thread's tone. */
vec2 family(float across, float along, float parity, float salt, float thick) {
  float k = floor(across);
  float id = mod(k, uThreads) + salt;
  float lump = slub(id, along);
  float width = min(0.98, thick + 0.1 * hash1(id * 5.3 + 9.0) + 0.2 * lump);
  float centre = 0.5 + wander(id, along);
  float d = (fract(across) - centre) / (0.5 * width);
  float profile = sqrt(max(0.0, 1.0 - d * d));
  float rise = clamp(0.5 + 0.9 * cos(PI * (along - 0.5 - k - parity)), 0.0, 1.0);
  float tone = pow(hash1(id * 8.1 + 3.0), 4.0) + 0.3 * lump;
  return vec2(profile * (0.3 + 0.7 * rise + 0.25 * lump), tone);
}

/* The height of the cloth, and the tone of whichever thread is on top */
vec2 cloth(vec2 p) {
  vec2 warp = family(p.x, p.y, 0.0, 0.0, 0.8);
  vec2 weft = family(p.y, p.x, 1.0, 1000.0, 0.86);
  return warp.x > weft.x ? warp : weft;
}

float height(vec2 p) {
  return cloth(p).x;
}

/* Value noise on a lattice that wraps every cells cells */
float wrapNoise(vec2 p, float cells) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash2(mod(i, cells));
  float b = hash2(mod(i + vec2(1.0, 0.0), cells));
  float c = hash2(mod(i + vec2(0.0, 1.0), cells));
  float d = hash2(mod(i + vec2(1.0, 1.0), cells));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

/* The shade colour and sheen of the cloth at p, in threads */
vec4 weave(vec2 p, vec2 frag) {
  float e = 0.25 * uThreads / uRes.x;
  vec2 top = cloth(p);
  float h = top.x;
  float gx = (height(p + vec2(e, 0.0)) - height(p - vec2(e, 0.0))) / (2.0 * e);
  float gy = (height(p + vec2(0.0, e)) - height(p - vec2(0.0, e))) / (2.0 * e);
  vec3 n = normalize(vec3(-0.22 * gx, -0.22 * gy, 1.0));
  vec3 light = normalize(vec3(-0.55, -0.75, 0.55));
  float lit = dot(n, light) - light.z;
  float hollow = 1.0 - smoothstep(0.0, 0.3, h);
  float fibre = hash2(floor(frag * 2.0)) - 0.5;
  float shade = clamp(max(0.0, -lit) * 1.1 + hollow * 0.45 + top.y * 0.28 + fibre * 0.08, 0.0, 1.0);
  vec3 warm = vec3(0.80, 0.77, 0.72);
  return vec4(mix(vec3(1.0), warm, shade), clamp(max(0.0, lit) * 1.8 * h, 0.0, 1.0));
}

void main() {
  vec2 frag = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  vec2 uv = frag / uRes;

  if (uMode == 2) {
    float n = 0.0;
    float amp = 0.5;
    float cells = 4.0;
    for (int o = 0; o < 4; o++) {
      n += amp * wrapNoise(uv * cells, cells);
      cells *= 2.0;
      amp *= 0.5;
    }
    float m = smoothstep(0.3, 0.8, n);
    gl_FragColor = vec4(vec3(1.0 - 0.05 * m), 1.0);
    return;
  }

  /* Four samples per pixel, or the threads alias into a grid where a screen pixel holds barely one thread */
  vec3 shade = vec3(0.0);
  float sheen = 0.0;
  for (int sx = 0; sx < 2; sx++) {
    for (int sy = 0; sy < 2; sy++) {
      vec2 at = frag - 0.5 + (vec2(float(sx), float(sy)) + 0.5) * 0.5;
      vec4 s = weave(at / uRes * uThreads, at);
      shade += s.rgb;
      sheen += s.a;
    }
  }
  gl_FragColor = uMode == 0 ? vec4(shade * 0.25, 1.0) : vec4(vec3(sheen * 0.25), 1.0);
}
`

export type WeaveTiles = {
  /* Darkens the hollows between threads and the sides facing away from the light; laid on with multiply */
  shade: string,
  /* Catches the light on the tops of the threads; laid on with screen */
  sheen: string,
  /* Broad blotches in the priming, drawn small and stretched */
  mottle: string,
  /* CSS pixels across the weave tiles */
  size: number,
}

type WeaveTileOptions = {
  threads: number,
  pitch: number,
  scale: number,
  seed?: number,
}

const MOTTLE_PX = 128

function compile(gl: WebGLRenderingContext, type: number, source: string) {
  const shader = gl.createShader(type)!
  gl.shaderSource(shader, source)
  gl.compileShader(shader)
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) ?? 'compile')
  return shader
}

function toUrl(canvas: HTMLCanvasElement): Promise<string> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(URL.createObjectURL(blob)) : reject(new Error('toBlob'))), 'image/png')
  })
}

export async function renderWeaveTiles({ threads, pitch, scale, seed = 7 }: WeaveTileOptions): Promise<WeaveTiles> {
  const canvas = document.createElement('canvas')
  const gl = canvas.getContext('webgl', { preserveDrawingBuffer: true, antialias: false, alpha: false })
  if (!gl) throw new Error('webgl')

  const program = gl.createProgram()!
  gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, VERTEX))
  gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, FRAGMENT))
  gl.linkProgram(program)
  /* Asking for the link status blocks until the driver finishes compiling, which can take hundreds of
     milliseconds on a cold shader cache; where the driver compiles in the background, wait for it instead */
  const parallel = gl.getExtension('KHR_parallel_shader_compile')
  if (parallel) {
    while (!gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR)) {
      await new Promise((resolve) => setTimeout(resolve, 16))
      if (gl.isContextLost()) throw new Error('context lost')
    }
  }
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) ?? 'link')
  gl.useProgram(program)

  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  const aPos = gl.getAttribLocation(program, 'aPos')
  gl.enableVertexAttribArray(aPos)
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0)

  const uRes = gl.getUniformLocation(program, 'uRes')
  const uMode = gl.getUniformLocation(program, 'uMode')
  gl.uniform1f(gl.getUniformLocation(program, 'uThreads'), threads)
  gl.uniform1f(gl.getUniformLocation(program, 'uSeed'), seed)

  const draw = (px: number, mode: number) => {
    canvas.width = px
    canvas.height = px
    gl.viewport(0, 0, px, px)
    gl.uniform2f(uRes, px, px)
    gl.uniform1i(uMode, mode)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    return toUrl(canvas)
  }

  const size = threads * pitch
  const px = Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE), Math.round(size * scale))
  try {
    const shade = await draw(px, 0)
    const sheen = await draw(px, 1)
    const mottle = await draw(MOTTLE_PX, 2)
    return { shade, sheen, mottle, size }
  } finally {
    gl.getExtension('WEBGL_lose_context')?.loseContext()
  }
}
