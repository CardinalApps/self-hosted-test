/* GLSL shared by the paint animations, so paint drawn by one canvas continues seamlessly from another */

export const PAINT_NOISE = `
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

/* hash21 shows a lattice on integer inputs, which a grid of patches would give away */
float cellHash(vec2 id, float s) {
  return fract(sin(dot(id, vec2(127.1, 311.7)) + s * 17.13) * 43758.5453);
}
`

/* Needs uColors and uColorCount declared by the including shader */
export const PAINT_PALETTE = `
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

/* Needs PAINT_NOISE. The Loom wash's domain-warped fbm, folded slowly so the colours melt into each other */
export const PAINT_WASH = `
float washField(vec2 p, float t, float warp) {
  vec2 q = vec2(
    fbm(p + vec2(0.0, t * 0.05)),
    fbm(p + vec2(5.2, 1.3) - vec2(t * 0.04, 0.0))
  );
  vec2 r = vec2(
    fbm(p + 4.0 * warp * q + vec2(1.7, 9.2) + vec2(0.0, t * 0.03)),
    fbm(p + 4.0 * warp * q + vec2(8.3, 2.8) - vec2(t * 0.026, 0.0))
  );
  return fbm(p + 4.0 * warp * r);
}
`
