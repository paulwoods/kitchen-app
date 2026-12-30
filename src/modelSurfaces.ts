import {
  DataTexture,
  DataUtils,
  EquirectangularReflectionMapping,
  Float32BufferAttribute,
  HalfFloatType,
  LinearFilter,
  LinearMipmapLinearFilter,
  LinearSRGBColorSpace,
  MeshPhongMaterial,
  RepeatWrapping,
  SRGBColorSpace,
  Vector3,
  type BufferGeometry,
  type MeshPhongMaterialParameters,
  type Texture,
} from 'three'
import { INCH } from './domain/length.ts'
import { isDark, type Material } from './domain/looks.ts'

// How each material looks in the 3D Model: its pattern, worked out here rather than loaded, and its shine. Only modelScene.ts uses it.

// A number from 0 to 1 for a pair of whole numbers, the same every time.
function chance(x: number, y: number, seed: number) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(seed, 1274126177)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 2 ** 32
}
const smooth = (t: number) => t * t * (3 - 2 * t)
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const wrap = (i: number, n: number) => ((i % n) + n) % n
// Smooth noise from 0 to 1, which comes round again after `across` by `along` steps.
function noise(u: number, v: number, across: number, along: number, seed: number) {
  const [x, y] = [u * across, v * along]
  const [x0, y0] = [Math.floor(x), Math.floor(y)]
  const [left, right, top, bottom] = [wrap(x0, across), wrap(x0 + 1, across), wrap(y0, along), wrap(y0 + 1, along)]
  const fx = smooth(x - x0)
  return mix(mix(chance(left, top, seed), chance(right, top, seed), fx), mix(chance(left, bottom, seed), chance(right, bottom, seed), fx), smooth(y - y0))
}
// The same, centered on 0, with finer noise laid over it.
function rough(u: number, v: number, across: number, along: number, seed: number, layers = 3) {
  let sum = 0
  for (let i = 0; i < layers; i++) sum += (noise(u, v, across * 2 ** i, along * 2 ** i, seed + i) - 0.5) / 2 ** i // a loop, as this runs millions of times
  return sum
}

// How much lighter (up to 1, white) or darker (down to -1, black) than its color a surface is, at a place on its pattern:
// `u` across the grain and `v` along it, each from 0 to 1 over the pattern's size. `pixels` is how many each way it is drawn with, if fewer than usual do.
type Pattern = { size: [across: number, along: number]; pixels?: number; at: (u: number, v: number) => number }

const grain = (u: number, v: number, inches: number, seed: number) => {
  const bent = u + 0.02 * rough(u, v, 4, 3, seed + 9, 2)
  return 0.26 * rough(bent, v, Math.round(inches * 1.2), 2, seed) + 0.2 * rough(bent, v, inches * 5, 4, seed + 5, 2)
}
// Boards side by side, each with its own grain and shade, and dark joints: `ends` is how many lengths each is cut into.
const boards = (size: Pattern['size'], count: number, ends: number, shade: number, joint: number): Pattern => ({
  size,
  at: (u, v) => {
    const board = Math.floor(u * count)
    const from = chance(board, 1, 71)
    const place = (v + from) * ends
    const cut = Math.floor(place) % ends
    const edge = Math.min((u * count - board) * (size[0] / count), (1 + board - u * count) * (size[0] / count))
    const end = Math.min(place - Math.floor(place), 1 - (place - Math.floor(place))) * (size[1] / ends)
    if (Math.min(edge, end) < joint / 2) return -0.45
    return shade * (chance(board, cut, 72) - 0.5) + 0.8 * grain(u, (v + chance(board, cut, 73)) % 1, size[0], 74)
  },
})
const TILES = 4
const PATTERNS: Record<Exclude<Material, 'paint' | 'chrome'>, Pattern> = {
  wood: { size: [24, 72], at: (u, v) => grain(u, v, 24, 11) },
  'butcher-block': boards([24, 72], 14, 3, 0.3, 0.06),
  planks: boards([40, 96], 8, 2, 0.22, 0.16),
  granite: {
    size: [24, 24],
    at: (u, v) => {
      const [fleck, spot] = [noise(u, v, 96, 96, 21), noise(u, v, 60, 60, 22)]
      return 0.5 * rough(u, v, 14, 14, 23) + (fleck > 0.72 ? 0.34 : 0) - (spot > 0.7 ? 0.42 : 0)
    },
  },
  marble: {
    size: [60, 60],
    at: (u, v) => {
      // Slanting lines, bent out of shape.
      const vein = (count: number, seed: number, wide: number) => {
        const t = count * (u + v) + 1.6 * rough(u, v, 3, 3, seed, 5)
        return Math.max(0, 1 - Math.abs(t - Math.round(t)) / wide)
      }
      return -0.38 * vein(2, 31, 0.05) * noise(u, v, 6, 6, 33) - 0.3 * vein(3, 41, 0.025) * noise(u, v, 5, 5, 43) + 0.12 * rough(u, v, 4, 4, 51)
    },
  },
  quartz: { size: [24, 24], pixels: 256, at: (u, v) => 0.05 * rough(u, v, 90, 90, 61, 2) },
  stone: { size: [48, 48], pixels: 256, at: (u, v) => 0.22 * rough(u, v, 8, 8, 81, 5) },
  tile: {
    size: [12 * TILES, 12 * TILES],
    at: (u, v) => {
      const [x, y] = [u * TILES, v * TILES]
      const edge = Math.min(...[x, y].map((t) => Math.min(t % 1, 1 - (t % 1)))) * 12
      return edge < 0.125 ? -0.35 : 0.07 * (chance(Math.floor(x), Math.floor(y), 91) - 0.5) + 0.05 * rough(u, v, 16, 16, 92)
    },
  },
  metal: { size: [12, 48], pixels: 256, at: (u, v) => 0.12 * rough(u, v, 90, 3, 101, 2) },
}

const PIXELS = 512
function patternTexture(pattern: Pattern, color: string, flip: boolean): Texture {
  const pixels = pattern.pixels ?? PIXELS
  const base = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16))
  const data = new Uint8Array(pixels * pixels * 4)
  for (let y = 0; y < pixels; y++)
    for (let x = 0; x < pixels; x++) {
      const t = pattern.at((x + 0.5) / pixels, (y + 0.5) / pixels) * (flip ? -0.6 : 1)
      const i = 4 * (y * pixels + x)
      base.forEach((c, k) => (data[i + k] = Math.round(t < 0 ? c * (1 + t) : c + (255 - c) * t)))
      data[i + 3] = 255
    }
  const texture = new DataTexture(data, pixels, pixels)
  Object.assign(texture, { colorSpace: SRGBColorSpace, wrapS: RepeatWrapping, wrapT: RepeatWrapping, magFilter: LinearFilter, minFilter: LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 4, needsUpdate: true })
  const [across, along] = pattern.size
  texture.repeat.set(1 / (across * INCH), 1 / (along * INCH))
  return texture
}

// What shiny things reflect: a pale room, lighter toward its ceiling, with a long bright window on two sides.
export function surroundings(): Texture {
  const [w, h] = [64, 32]
  const data = new Uint16Array(w * h * 4)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const up = y / (h - 1) // from the floor to the ceiling
      const window = up > 0.52 && up < 0.72 && (x % (w / 2)) > 5 && (x % (w / 2)) < 15
      const light = window ? 1.6 : 0.35 + 0.65 * up
      data.set([light, light, light, 1].map(DataUtils.toHalfFloat), 4 * (y * w + x))
    }
  const texture = new DataTexture(data, w, h)
  Object.assign(texture, { type: HalfFloatType, mapping: EquirectangularReflectionMapping, colorSpace: LinearSRGBColorSpace, magFilter: LinearFilter, minFilter: LinearFilter, needsUpdate: true })
  return texture
}

// How sharp and bright its highlights are, and how much of its surroundings it reflects, if any.
const GLOSSY = { specular: '#555555', shininess: 90, reflectivity: 0.08 }
const SHINE: Record<Material, MeshPhongMaterialParameters> = {
  paint: { specular: '#1c1c1c', shininess: 25 },
  wood: { specular: '#161616', shininess: 15 },
  'butcher-block': { specular: '#161616', shininess: 15 },
  planks: { specular: '#1c1c1c', shininess: 25 },
  granite: GLOSSY,
  marble: GLOSSY,
  quartz: GLOSSY,
  stone: { specular: '#333333', shininess: 40 },
  tile: { specular: '#444444', shininess: 60, reflectivity: 0.05 },
  metal: { specular: '#444444', shininess: 30, reflectivity: 0.2 },
  chrome: { specular: '#888888', shininess: 120, reflectivity: 0.55 },
}

// A surface of a material in its color. Joints, veins and flecks are lighter than a dark stone or tile, and joints than black planks, or they would not show.
export function surface(material: Material, color: string, envMap: Texture): MeshPhongMaterial {
  const plain = material === 'paint' || material === 'chrome'
  const flip = material === 'planks' ? isDark(color, 48) : isDark(color) && ['granite', 'marble', 'tile'].includes(material)
  const shine = SHINE[material]
  return new MeshPhongMaterial({ ...(plain ? { color } : { map: patternTexture(PATTERNS[material], color, flip) }), ...(shine.reflectivity && { envMap }), ...shine })
}

// Lays a pattern on each face of a shape at its real size, its grain along `way` (one for the whole, or one for each face) or,
// on a face across that, along the longer side of the board's end. `scale` is what the mesh stretches the geometry by; `from`
// moves the pattern, so that boards alike don't look alike. The geometry must not share points between its faces.
export function layPattern(geometry: BufferGeometry, way: Vector3 | Vector3[], scale = new Vector3(1, 1, 1), from = [0, 0]) {
  const at = geometry.getAttribute('position')
  const uv = new Float32Array(at.count * 2)
  const [a, b, c, normal, along, across] = Array.from({ length: 6 }, () => new Vector3())
  for (let i = 0; i < at.count; i += 3) {
    ;[a, b, c].forEach((p, j) => p.fromBufferAttribute(at, i + j).multiply(scale))
    normal.crossVectors(across.subVectors(b, a), along.subVectors(c, a)).normalize()
    along.copy(Array.isArray(way) ? way[i / 3] : way).normalize()
    if (Math.abs(normal.dot(along)) > 0.9) along.set(Math.abs(normal.y) > 0.9 ? 1 : 0, 0, 0).add(new Vector3(-normal.z, 0, normal.x))
    along.addScaledVector(normal, -normal.dot(along)).normalize()
    across.crossVectors(along, normal)
    ;[a, b, c].forEach((p, j) => uv.set([p.dot(across) + from[0], p.dot(along) + from[1]], 2 * (i + j)))
  }
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2))
}
