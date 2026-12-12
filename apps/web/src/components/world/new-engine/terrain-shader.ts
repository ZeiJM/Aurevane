// Terrain program and batch partitioning from the supplied travel engine, revision 4c4d923.
import { BufferImageSource, Texture } from 'pixi.js'
import { displayColorShader, project2DShader, waterUVShader } from './shaders'

const linear = (value: number) => {
  const normalized = value / 255
  return normalized <= 0.04045 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4
}

export const linearRenderColor = (color: number | string) => {
  const rgb = typeof color === 'number' ? color : Number.parseInt(color.slice(1), 16)
  return { r: linear((rgb >>> 16) & 255), g: linear((rgb >>> 8) & 255), b: linear(rgb & 255) }
}

/** Splits a vertex stream at triangle boundaries whenever it would need more image slots than bound. */
export const textureRanges = (slots: Float32Array, capacity: number) => {
  const ranges: { start: number; end: number; slots: number[] }[] = []
  let current = { start: 0, end: 0, slots: [] as number[] }
  for (let triangle = 0; triangle * 3 < slots.length; triangle++) {
    const used = new Set<number>()
    for (let vertex = triangle * 3; vertex < triangle * 3 + 3; vertex++) {
      const slot = slots[vertex] ?? 0
      if (slot) used.add(slot)
    }
    const missing = [...used].filter((slot) => !current.slots.includes(slot))
    if (current.slots.length + missing.length > capacity) {
      ranges.push(current)
      current = { start: triangle * 3, end: triangle * 3, slots: [] }
    }
    for (const slot of used) if (!current.slots.includes(slot)) current.slots.push(slot)
    current.end = triangle * 3 + 3
  }
  if (current.end > current.start) ranges.push(current)
  return ranges
}

export const terrainVertex = `precision highp float;
attribute vec2 aPosition; attribute vec2 aUV; attribute vec4 aColor; attribute float aKind; attribute float aSlot; attribute float aWave; attribute vec2 aRelief;
varying vec2 vUV; varying vec4 vColor; varying float vKind; varying float vSlot; varying float vWave; varying vec2 vRelief; varying vec2 vGround; varying vec2 vLocal;
uniform vec2 uOrigin;
${project2DShader}
void main() {
  vUV = aUV; vColor = aColor; vKind = aKind; vSlot = aSlot; vWave = aWave; vRelief = aRelief;
  vGround = aPosition + uOrigin; vLocal = aPosition;
  gl_Position = project2D(aPosition);
}`

const glslColor = (hex: string) => {
  const { r, g, b } = linearRenderColor(hex)
  return `vec3(${r.toFixed(5)}, ${g.toFixed(5)}, ${b.toFixed(5)})`
}

/**
 * Ground-plane effects in world units (Y doubled to undo the hex squash), snapped to the
 * scenery's 1.5-unit pixel grid. The seabed is opaque, depth-tinted on the CPU and lit by
 * shallow caustics; the surface above it is translucent water or, off icy coasts, clear
 * ice whose shore edge packs into snow. Per-tile tints shift the surface color directly.
 */
const terrainReliefShader = `
const vec3 ICE_SNOW = ${glslColor('#e3edef')};
const vec3 ICE_SHORE = ${glslColor('#c9dee3')};
const vec3 ICE_CLEAR = ${glslColor('#a9cad3')};
const vec3 ICE_CRACK = ${glslColor('#6a8f9f')};
const vec3 FOAM = ${glslColor('#dbe8e2')};
vec2 snapGround(vec2 world) { return floor(vec2(world.x, world.y * 2.0) / 1.5) * 1.5; }
float heightField(vec2 ground) {
  return texture2D(uRelief, ground / 1100.0).r * 0.62
    + texture2D(uRelief, ground / 410.0 + vec2(0.37, 0.61)).r * 0.28
    + texture2D(uRelief, ground / 150.0 + vec2(0.13, 0.29)).r * 0.1;
}
vec2 hash2(vec2 p) {
  return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453);
}
/** Distance to the nearest cell border of a jittered grid, for crack networks. */
float cellBorder(vec2 p) {
  vec2 cell = floor(p), local = fract(p);
  float first = 8.0, second = 8.0;
  for (int y = -1; y <= 1; y++)
    for (int x = -1; x <= 1; x++) {
      vec2 offset = vec2(float(x), float(y));
      float distance = length(offset + hash2(cell + offset) * 0.8 + 0.1 - local);
      if (distance < first) { second = first; first = distance; }
      else if (distance < second) second = distance;
    }
  return second - first;
}
vec3 seabed(vec2 ground, float depth, float frozen, vec3 tint, float still, float time) {
  vec3 color = tint * (0.93 + still * 0.14);
  vec2 caustic = ground / 30.0;
  float light = sin(caustic.x * 1.7 + time * 0.9 + sin(caustic.y * 1.3 - time * 0.6) * 1.6)
    + sin(caustic.y * 1.9 - time * 0.7 + sin(caustic.x * 1.1 + time * 0.5) * 1.6);
  float shallow = (1.0 - depth) * (1.0 - depth);
  return color + step(1.4, light) * shallow * (1.0 - frozen) * 0.06;
}
vec4 waterSurface(vec2 ground, float shore, float frozen, vec3 tint, float grain, float still, float time, float rain) {
  float edge = frozen + (heightField(ground * 3.1 + 211.0) - 0.5) * 0.9 - 0.5;
  if (edge > 0.0) {
    // Clear ice over deeper water lets the terraced bed show; wind packs snow along the shore.
    vec3 ice = mix(ICE_SHORE, ICE_CLEAR, step(0.35, shore));
    float alpha = mix(0.92, 0.78, step(0.35, shore));
    float drift = heightField(ground * 2.3 + 77.0) + (1.0 - shore) * 0.2;
    float snow = step(0.68, drift);
    ice = mix(ice, ICE_SNOW, snow);
    alpha = mix(alpha, 0.97, snow);
    ice *= 0.97 + still * 0.06;
    float sheen = fract((ground.x + ground.y * 0.6) / 96.0);
    ice *= 1.0 + step(sheen, 0.035) * 0.06;
    float fracture = step(0.5, heightField(ground * 1.4 + 31.0));
    vec2 crackSpace = ground / vec2(70.0, 52.0);
    float crack = step(cellBorder(crackSpace), 0.022) * fracture;
    float lip = step(cellBorder(crackSpace + vec2(0.0, 1.5 / 52.0)), 0.022) * fracture * (1.0 - crack);
    ice = mix(ice, ICE_CRACK, crack * 0.8);
    ice = mix(ice, ICE_SNOW, lip * 0.5);
    alpha = max(alpha, max(crack, lip) * 0.9);
    float rim = step(edge, 0.05);
    return vec4(mix(ice, ICE_SNOW, rim), max(alpha, rim * 0.95));
  }
  vec3 water = tint * (0.93 + grain * 0.14);
  float alpha = 0.32 + shore * 0.14;
  float swash = 0.08 + 0.035 * sin(time * 1.3 + heightField(ground * 2.0) * 12.0);
  float foam = step(shore, swash);
  water = mix(water, FOAM, foam * 0.55);
  alpha = mix(alpha, 0.7, foam);
  // Wave crests: a sparse scatter of one-pixel dashes, each on its own clock, that stretch,
  // drift a pixel or two and fade, so the surface stays lively without pulsing in unison.
  vec2 crestCell = floor(ground / vec2(24.0, 15.0));
  vec2 crestSeed = hash2(crestCell);
  float crestLife = fract(time / (2.6 + crestSeed.y * 3.4) + crestSeed.x);
  float crestRise = sin(crestLife * 3.14159);
  vec2 crestAt = ground - crestCell * vec2(24.0, 15.0) - vec2(3.0 + crestSeed.x * 15.0 + crestLife * 1.5, 3.0 + crestSeed.y * 9.0);
  float crest = step(0.72, hash2(crestCell + 17.0).x) * step(0.0, crestAt.x) * step(crestAt.x, 1.5 + floor(crestRise * 2.0) * 1.5)
    * step(0.0, crestAt.y) * step(crestAt.y, 1.4) * step(0.45, crestRise);
  water = mix(water, FOAM, crest * (0.25 + shore * 0.2));
  alpha = max(alpha, crest * 0.6);
  // Rain lands as sparse rings that open from a splash pixel; uRain scales how many cells catch a drop.
  if (rain > 0.01) {
    vec2 dropCell = floor(ground / 21.0);
    vec2 dropSeed = hash2(dropCell + 31.0);
    float dropRate = 1.0 / (0.8 + dropSeed.y * 0.9);
    float dropClock = time * dropRate + dropSeed.x * 9.0;
    float dropLife = fract(dropClock);
    vec2 spot = (dropCell + 0.3 + 0.4 * hash2(dropCell + floor(dropClock))) * 21.0;
    float reach = length(ground - spot);
    float falling = step(hash2(dropCell + floor(dropClock) + 5.0).x, rain * 0.35);
    float ring = step(abs(reach - 0.75 - dropLife * 4.5), 0.75) * (1.0 - dropLife) * step(0.08, dropLife);
    float splash = step(reach, 0.8) * step(dropLife, 0.1);
    float drop = falling * max(ring * 0.32, splash * 0.5);
    water = mix(water, FOAM, drop);
    alpha = max(alpha, drop);
  }
  // Open water darkens against the floe edge.
  water *= 1.0 - step(-0.12, edge) * step(0.01, frozen) * 0.15;
  return vec4(water, alpha);
}
`

export const terrainFragment = `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 vUV; varying vec4 vColor; varying float vKind; varying float vSlot; varying float vWave; varying vec2 vRelief; varying vec2 vGround; varying vec2 vLocal;
uniform sampler2D uNoise; uniform sampler2D uRelief; uniform sampler2D uImage1; uniform sampler2D uImage2; uniform sampler2D uImage3; uniform sampler2D uImage4;
uniform float uTime; uniform float uRain; uniform vec3 uAmbient;
${displayColorShader}
${waterUVShader}
${terrainReliefShader}
vec3 image(float slot, vec2 uv) {
  if (slot < 1.5) return texture2D(uImage1, uv).rgb;
  if (slot < 2.5) return texture2D(uImage2, uv).rgb;
  if (slot < 3.5) return texture2D(uImage3, uv).rgb;
  return texture2D(uImage4, uv).rgb;
}
void main() {
  vec2 uv = vWave >= 0.0 ? waterUV(vUV, uTime + vWave) : vUV;
  uv = vec2(fract(uv.x), 1.0 - fract(uv.y));
  vec3 color = vColor.rgb;
  float alpha = vColor.a;
  if (vKind > 5.5) color *= 0.88 + texture2D(uNoise, fract(vLocal / 128.0)).r * 0.24;
  else if (vKind < 4.5) {
    if (vKind > 2.5) {
      vec2 ground = snapGround(vGround);
      float still = texture2D(uNoise, vec2(fract(vUV.x), 1.0 - fract(vUV.y))).r;
      if (vKind > 3.5) color = seabed(ground, vRelief.x, vRelief.y, color, still, uTime);
      else {
        vec4 surface = waterSurface(ground, vRelief.x, vRelief.y, color, texture2D(uNoise, uv).r, still, uTime, uRain);
        color = surface.rgb;
        alpha = surface.a;
      }
    }
    else if (vKind > 1.5) color *= 0.78 + dot(linearColor(image(vSlot, uv)), vec3(0.2126, 0.7152, 0.0722)) * 0.35;
    else if (vKind > 0.5) color *= 0.84 + texture2D(uNoise, uv).r * 0.32;
  }
  gl_FragColor = vec4(displayColor(color) * uAmbient * alpha, alpha);
}`

/** Smooth tiling value noise for the shared relief field; repeat addressing needs a power-of-two size. */
export const createReliefTexture = () => {
  const size = 64
  let state = 0x5a17c3
  let values = Array.from({ length: size * size }, () => {
    state = Math.imul(state ^ (state >>> 15), 0x2c1b3c6d) >>> 0
    state = Math.imul(state ^ (state >>> 12), 0x297a2d39) >>> 0
    return (state >>> 8) / 0xffffff
  })
  for (let pass = 0; pass < 3; pass++)
    values = values.map((_, index) => {
      const x = index % size,
        y = Math.floor(index / size)
      let sum = 0
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++)
          sum += values[((y + dy + size) % size) * size + ((x + dx + size) % size)] ?? 0
      return sum / 9
    })
  const min = Math.min(...values),
    max = Math.max(...values)
  const pixels = new Uint8Array(size * size * 4)
  values.forEach((value, index) => {
    const tone = Math.round(((value - min) / (max - min)) * 255)
    pixels.set([tone, tone, tone, 255], index * 4)
  })
  return new Texture({
    source: new BufferImageSource({
      resource: pixels,
      width: size,
      height: size,
      format: 'rgba8unorm',
      scaleMode: 'linear',
      addressMode: 'repeat',
    }),
  })
}

export const createNoiseTexture = () => {
  const pixels = new Uint8Array(64 * 64 * 4)
  let state = 0x93a41
  for (let index = 0; index < pixels.length; index += 4) {
    state = Math.imul(state ^ (state >>> 15), 0x21f0aaad)
    const noise = 96 + (state >>> 27) * 2
    pixels[index] = pixels[index + 1] = pixels[index + 2] = noise
    pixels[index + 3] = 255
  }
  // Connected clusters read as material grain instead of television noise.
  for (let cluster = 0; cluster < 95; cluster++) {
    const x = (cluster * 29 + 7) % 62,
      y = (cluster * 17 + 3) % 62
    for (const [dx, dy, tone] of [
      [0, 0, 184],
      [1, 0, 168],
      [1, 1, 88],
    ] as const) {
      const index = ((y + dy) * 64 + x + dx) * 4
      pixels[index] = pixels[index + 1] = pixels[index + 2] = tone
    }
  }
  return new Texture({
    source: new BufferImageSource({
      resource: pixels,
      width: 64,
      height: 64,
      format: 'rgba8unorm',
      scaleMode: 'nearest',
    }),
  })
}
