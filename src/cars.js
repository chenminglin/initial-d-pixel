import { canvas, cos, sin, round } from './draw.js'
import { paints, alloys } from './part-palette.js'

// Same paint and lower-panel pigments as tools/initial-d-cars.py. Match
// generated shades exactly so glass, lamps, door lettering and trim survive.
// The last two values are the bumper planes in the original slice.
const profiles = {
  ae86: [0xdce5eb, null, 4, 132],
  fc3s: [0xedf0f0, 0xb9c3c9, 2, 133],
  fd3s: [0xffc329, 0xd28112, 1, 135],
  r32: [0x42474e, 0x262a32, 0, 135],
  s13: [0x92b1a5, 0x68757a, 3, 132],
  eg6: [0xe52e3a, 0xa51d2b, 10, 126],
  sileighty: [0x575abd, 0x343378, 4, 133],
  evo3: [0x393b42, 0x272830, 0, 135],
  sw20: [0x514e80, 0x34334f, 6, 129],
  ap1: [0x324f7e, 0x212d51, 4, 134],
  gc8: [0x3154a8, 0x20356b, 2, 134],
  ea11r: [0xc74442, 0x8e262b, 18, 119],
  levin: [0xf1efea, null, 5, 131],
  ek9: [0xffda23, 0xc29122, 12, 126],
  evo4: [0xedeff5, 0xb2bbcc, 1, 134],
  sxe10: [0xaebdca, 0x778598, 2, 134],
}
// RGB to little-endian RGBA with the generator's blue-channel lift.
function tint(rgb, k = 1, lift = 0) {
  const channel = (shift, bias = 0) => Math.min(255, ((rgb >> shift) & 255) * k + bias) | 0
  return (0xff000000 | (channel(0, lift) << 16) | (channel(8) << 8) | channel(16)) >>> 0
}
// Match only lamp glass on the bumper planes, including the lifted pods.
const headGlass = new Set([0xe8ecce, 0xfffbe4, 0xeee7c3, 0xefecd5, 0xcda54c, 0xcfdfd9,
  0xd6e3df, 0x92a6b4, 0xe8d8ab, 0xa79b96, 0xab8b8f, 0x899caa, 0x888da0].map(rgb => tint(rgb)))
const tailGlass = new Set([0xff5b48, 0x9c252f, 0x7a202c, 0xe75049, 0xce3842, 0xbf3b45,
  0xc9444e, 0x9b293b, 0xe25753, 0xe35356, 0x8f2a35].map(rgb => tint(rgb)))
function customize(pixels, id, { paint, body, tip, decal, lights }, anchors) {
  const track = anchors[2]
  const [base, low, rear, nose] = profiles[id]
  const special = body === 'special' && (id === 'ae86' || id === 'fd3s')
  const livery = paint === 'livery' && (id === 'ae86' || id === 'fd3s')
  const pigment = livery ? (id === 'ae86' ? 0xf1f2f0 : 0xffb522) : paints[paint] || base
  const shades = new Map()
  const hasDecal = ['stripe', 'number', 'checker', 'bolt', 'duotone'].includes(decal)
  if (pigment !== base || hasDecal) {
    const factors = [.65, .7, .75, .91, 1.035, 1.06, 1.09, 1.11]
    for (let z = 6; z <= 28; z++) factors.push(.66 + z * .014)
    for (const color of [base, low]) {
      if (!color) continue
      const weight = color === base ? 1 : .68
      shades.set(tint(color), weight)
      for (const k of factors) shades.set(tint(color, k, 1.5), weight * k)
    }
    if (id === 'fd3s') shades.set(tint(0x774b16), .47)
    if (id === 'gc8') {
      shades.set(tint(0x395ab0), 1.06)
      shades.set(tint(0x4d67ba), 1.15)
      shades.set(tint(0x293e83), .8)
    }
  }
  // Pad both ends symmetrically, preserving wheel anchors and the model pivot.
  const w = 152, data = new Uint32Array(w * 62 * 46)
  const at = (x, y, z) => (46 * y + z) * w + x + 8
  const wing = body === 'wing' || (special && id === 'fd3s')
  const ducktail = body === 'ducktail'
  const replace = (wing || ducktail) && ['fd3s', 'r32', 'gc8', 'evo3', 'sw20', 'evo4', 'ek9'].includes(id)
  const spoilerEnd = id === 'sw20' ? 19 : id === 'ek9' ? 18 : 14
  const spoilerBase = id === 'fd3s' ? 26 : id === 'evo4' ? 28 : id === 'ek9' ? 40 : 29
  for (let y = 0; y < 62; y++)
    for (let z = 0; z < 46; z++)
      for (let x = rear; x <= nose; x++) {
        const pixel = pixels[(46 * y + z) * 136 + x]
        if (!pixel) continue
        if (replace && x <= spoilerEnd && z >= spoilerBase) continue
        if ((lights === 'warm' || lights === 'ice') && x >= nose - 5 && headGlass.has(pixel)) {
          const shine = z % 3 === 0
          data[at(x, y, z)] = lights === 'ice' ? tint(shine ? 0xd8ffff : 0x51cfff) : tint(shine ? 0xffef99 : 0xffac18)
          continue
        }
        if (lights === 'redtail' && x === rear && tailGlass.has(pixel)) {
          data[at(x, y, z)] = tint((y + z) % 5 === 0 ? 0xff8898 : z % 3 === 0 ? 0xff183f : 0xc40029)
          continue
        }
        const k = shades.get(pixel)
        let rgb = pigment
        if (k && livery) {
          const offset = Math.abs(y - 30.5)
          if (id === 'ae86') {
            if (x >= 88 && z >= 19 && offset < 21) rgb = 0x202838
            if ((y >= 39 && y <= 44 && z >= 19) || (offset > 23 && z === 15)) rgb = 0xf03738
          } else if ((offset > 2 && offset < 10 && z >= 18) ||
            (offset > 22 && x + z * 2 > 91 && x + z * 2 < 106)) rgb = 0x252032
        }
        data[at(x, y, z)] = k && pigment !== base ? tint(rgb, k, 1.5) : pixel
      }
  // Decals sit on the finished paint, not on glass or the bolt-on parts.
  // Use source pigments for the mask so special liveries can take vinyl too.
  if (hasDecal) {
    const ink = tint(0x101624), paper = tint(0xfff8e2)
    function graphic(u, v, original) {
      if (decal === 'duotone') {
        const d = v - Math.floor(u / 8)
        if (d >= -6 && d <= 4) return d < -3 || d === 4 ? paper : tint(d < 2 ? 0x1753cd : 0x48bcff)
      } else if (decal === 'bolt') {
        const d = v - Math.floor(u * .45) + (u > 0 ? 5 : -1)
        if (d >= -3 && d <= 3) return d === -3 ? ink : tint(d === -2 ? 0xff7121 : 0xffec22)
      }
      return original
    }
    function roundel(dx, dy) {
      const d = dx * dx + dy * dy
      if (d > 49) return
      if (d > 33) return tint(0xe23234)
      return (dy >= 2 && Math.abs(dx) <= 3) ||
        (dy < 2 && dy >= -4 && Math.abs(dx - 1 - dy * .5) <= 1) ? ink : paper
    }
    for (let x = rear + 4; x <= nose - 3; x++)
      for (let y = 21; y <= 40; y++) {
        let z = 45
        while (z && !data[at(x, y, z)]) z--
        const source = pixels[(46 * y + z) * 136 + x]
        const fabric = (id === 'ap1' || id === 'ea11r') && source === tint(0x282a35, 1.2, 1.5)
        const roof = z >= 39 && source === tint(base, 1.11, 1.5)
        const deck = (x >= 96 || x <= 25) && z <= 28 && shades.has(source)
        const carbon = id === 'levin' && (source === tint(0x333b4c) || source === tint(0x282e3c))
        if (!fabric && !roof && !deck && !carbon) continue
        const band = Math.floor(Math.abs(y - 30.5))
        const i = at(x, y, z)
        if (decal === 'stripe' && band >= 2)
          data[i] = band === 2 || band === 9 ? ink : tint(band === 3 ? 0xffed95 : 0xf8b72a)
        if (decal === 'checker')
          data[i] = (Math.floor(x / 5) + Math.floor((y - 21) / 5)) % 2 ? ink : paper
        if (decal === 'number') data[i] = roundel(y - 30.5, x - 107) || data[i]
        if (decal === 'bolt' || decal === 'duotone')
          data[i] = graphic(x - (x >= 96 ? 108 : x > 25 ? 55 : 15), y - 30, data[i])
      }
    // Side panels between the arches, below even the kei car's window line.
    if (decal !== 'stripe')
      for (let x = 54; x <= 82; x++)
        for (let z = 6; z <= 18; z++)
          for (const side of [-1, 1]) {
            let y = side < 0 ? 0 : 61
            while (Math.abs(y - 30.5) > 10 && !data[at(x, y, z)]) y -= side
            const i = at(x, y, z)
            if (!data[i]) continue
            if (decal === 'number') data[i] = roundel(side * (x - 67), z - 12) || data[i]
            else if (decal === 'bolt' || decal === 'duotone') data[i] = graphic(x - 68, z - 12, data[i])
            else if (z >= 8 && z < 18)
              data[i] = (Math.floor(x / 5) + Math.floor((z - 8) / 5)) % 2 ? ink : paper
          }
  }
  function box(x, y, z, length, width, height, rgb) {
    const color = tint(rgb)
    for (let j = y; j < y + width; j++)
      for (let h = z; h < z + height; h++) {
        const i = at(x, j, h)
        data.fill(color, i, i + length)
      }
  }
  const span = Math.round(track) + 4, dark = 0x131929, edge = 0x667487
  if (body === 'duct') {
    // Follow the local hood height on both sides of the centre stripe.
    const start = id === 'ea11r' ? 89 : 96
    for (const y of [18, 37])
      for (let x = start; x < start + 17; x++)
        for (let j = y; j < y + 7; j++) {
          let z = 45
          while (z && !data[at(x, j, z)]) z--
          if (!z) continue
          const blade = (x - start) % 5 === 1
          box(x, j, z, 1, 1, blade ? 3 : 2, blade ? edge : dark)
        }
  }
  if (body === 'fog') {
    box(nose, 18, 5, 5, 26, 3, dark)
    for (const y of [26, 35])
      for (let j = -4; j <= 4; j++)
        for (let h = -4; h <= 4; h++) {
          const d = j * j + h * h
          if (d > 19) continue
          box(nose + 1, y + j, 10 + h, 6, 1, 1, h > 2 ? edge : dark)
          if (d <= 12) box(nose + 7, y + j, 10 + h, 1, 1, 1,
            d > 8 ? 0xda7118 : h > 0 ? 0xfff9b4 : 0xffc22d)
        }
  }
  if (body === 'wide') {
    // Match the sprite generator's wheel openings, not a fixed wheelbase.
    for (const axle of anchors.slice(0, 2))
      for (let dx = -15; dx <= 15; dx++)
        for (let dz = -5; dz <= 15; dz++) {
          const r2 = dx * dx + dz * dz
          if (r2 < 121 || r2 > 231) continue
          const x = axle + 67.5 + dx, z = 10 + dz
          const width = Math.min(31, span + 3)
          const rivet = Math.abs(r2 - 174) < 14 && (dz === 0 || dz === 10 || dx === 0)
          for (const side of [31 - width, 31 + width - 7]) {
            box(x, side, z, 1, 7, 1, rivet ? 0xdce5ee : r2 > 195 ? 0x596477 : 0x242d40)
          }
        }
  }
  if (body === 'skirt') {
    const yEdge = Math.round(track) + 5
    const start = rear + 44, length = Math.min(38, nose - start - 35)
    for (const y of [31 - yEdge, 31 + yEdge - 4]) {
      box(start - 3, y, 3, length + 6, 4, 4, dark)
      box(start, y, 7, length, 4, 1, edge)
    }
  }
  if (body === 'canards') {
    // Two swept planes per bumper corner, mirrored about the centreline.
    for (const tier of [0, 1])
      for (let i = 0; i < 12; i++) {
        const y = span - 10 + i, z = 3 + tier * 6 + Math.floor(i / 3)
        const end = nose + 7 - tier * 2 - Math.floor(i / 2)
        for (const side of [30 - y, 31 + y]) {
          box(nose - 9, side, z, end - nose + 9, 1, 3, dark)
          box(end - 3, side, z + 2, 3, 1, 1, i >= 9 ? 0xff4945 : 0x9fbcd8)
        }
      }
  }
  if (body === 'diffuser') {
    box(rear - 3, 31 - span, 3, 12, span * 2, 5, dark)
    box(rear - 3, 31 - span, 7, 2, span * 2, 1, 0xe33142)
    // Recess the vanes behind the exhaust outlets so kits can be combined.
    for (const gap of [4, 12, span - 2])
      for (const side of [29 - gap, 31 + gap])
        for (let z = 1; z < 7; z++) {
          const x = rear - 5 + Math.floor(z / 3)
          box(x, side, z, 13, 2, 1, 0x333e50)
          box(x, side, z, 1, 2, 1, edge)
        }
  }
  if (body === 'lip' || special) {
    box(nose - 8, 31 - span, 2, 15, span * 2, 4, dark)
    box(nose + 5, 31 - span, 5, 2, span * 2, 1, edge)
    for (const side of [31 - span, 31 + span - 5]) {
      box(nose - 6, side, 6, 10, 5, 4, pigment)
      box(43, side, 2, 48, 5, 5, dark)
      box(43, side, 6, 48, 5, 2, pigment)
    }
  }
  if (wing) {
    const height = special ? 40 : id === 'ea11r' ? 32 : 38
    for (const side of [31 - span + 8, 31 + span - 11]) {
      for (let z = 19; z < height; z++)
        box(rear + 7 - Math.floor((z - 19) / 3), side, z, 4, 3, 1, dark)
    }
    for (let y = 31 - span; y < 31 + span; y++) {
      const sweep = special ? Math.floor(Math.abs(y - 30.5) / 4) : 0
      const x = rear - 5 + sweep
      box(x, y, height, 12, 1, 3, dark)
      box(x, y, height + 3, 11, 1, 1, special ? pigment : edge)
      if (Math.abs(y - 30.5) > span - 3)
        box(x - 1, y, height - 3, 15, 1, 9, special ? dark : pigment)
    }
  } else if (special) {
    for (let z = 20; z <= 30; z++)
      box(rear + 3 - Math.floor((z - 20) * .8), 6, z, 8, 50, 1, z > 28 ? dark : pigment)
  }
  if (ducktail) {
    let deck = 18
    for (let z = 18; z < 29; z++)
      if (data[at(rear + 16, 31, z)]) deck = z
    for (let y = 35 - span; y < 27 + span; y++) {
      const sweep = Math.floor(Math.abs(y - 30.5) / 8)
      for (let h = 0; h < 5; h++)
        box(rear + 10 + sweep - h, y, deck - 1 + h, 7, 1, 1, h === 4 ? edge : pigment)
    }
  }
  if (tip === 'center') {
    // A wide, chamfered single outlet with a machined upper lip.
    for (let z = 3; z <= 10; z++) {
      const half = Math.min(10, z + 5, 18 - z)
      box(rear - 7, 31 - half, z, 11, half * 2, 1, z >= 8 ? 0xb8d6ed : edge)
      if (z > 3 && z < 9) box(rear - 7, 33 - half, z, 1, half * 2 - 4, 1, 0x080d19)
    }
  }
  if (tip === 'quad') {
    for (const gap of [span - 14, span - 6])
      for (const y of [30 - gap, 31 + gap])
        for (let j = -3; j <= 3; j++)
          for (let h = -3; h <= 3; h++) {
            const d = j * j + h * h
            if (d > 11) continue
            box(rear - 6, y + j, 6 + h, 9, 1, 1, h > 1 ? edge : dark)
            box(rear - 7, y + j, 6 + h, 1, 1, 1, d < 5 ? 0x080d19 : h > 0 ? 0xedfaff : 0x97acca)
          }
  }
  if (tip === 'carbon') {
    const y = 31 + span - 15
    box(rear - 5, y, 4, 7, 12, 5, 0x273040)
    box(rear - 6, y, 4, 1, 12, 5, 0x525d6b)
    box(rear - 6, y + 1, 5, 1, 10, 3, 0x080d19)
  }
  if (tip === 'titanium') {
    const y = 31 + span - 10
    for (let j = -5; j <= 5; j++)
      for (let h = -5; h <= 5; h++) {
        const d = j * j + h * h
        if (d <= 25) {
          box(rear - 4, y + j, 7 + h, 6, 1, 1, h > 1 ? 0x5c749d : 0x4a3165)
          box(rear - 5, y + j, 7 + h, 1, 1, 1, d < 13 ? 0x080d19 : h > 0 ? 0x9adfff : 0x6558a7)
        }
      }
  }
  if (tip === 'stacked') {
    for (const [y, z] of [[31 + span - 15, 6], [31 + span - 7, 11]])
      for (let j = -4; j <= 4; j++)
        for (let h = -4; h <= 4; h++) {
          const d = j * j + h * h
          if (d > 16) continue
          box(rear - 6, y + j, z + h, 9, 1, 1, h > 1 ? 0x8b9bb0 : dark)
          box(rear - 7, y + j, z + h, 1, 1, 1, d < 8 ? 0x080d19 : h > 0 ? 0xf0f8ff : edge)
        }
  }
  if (tip === 'dual' || tip === 'twincenter') {
    const center = tip === 'twincenter'
    for (const y of center ? [25, 36] : [31 - span + 11, 31 + span - 12])
      for (let j = -4; j <= 4; j++)
        for (let h = -4; h <= 4; h++) {
          const d = j * j + h * h
          if (d <= 16) {
            box(rear - 5, y + j, 6 + h, 6, 1, 1, h > 1 ? 0x647287 : dark)
            box(rear - 6, y + j, 6 + h, 1, 1, 1, d < 8 ? 0x080d19 : h > 0 ? 0xe4f0ff : center ? 0x4a97c9 : 0x8996ab)
          }
        }
  }
  if (lights === 'neon') {
    const width = Math.min(span + 2, 30)
    const start = anchors[0] + 82.5, length = anchors[1] - anchors[0] - 30
    for (const y of [31 - width, 31 + width - 4]) {
      box(start, y, 1, length, 4, 2, 0x8e34ff)
      box(start, y, 3, length, 4, 1, 0xe09aff)
    }
    for (const x of [rear - 2, nose - 1]) box(x, 31 - span + 4, 1, 4, span * 2 - 8, 2, 0xae57ff)
  }
  return data
}

// Decode stacked layers once. Cull interior voxels in local model space.
function shell(img, w, h, zCount, edit) {
  if (img.width !== w * zCount || img.height !== h) throw new Error('Invalid sprite stack')
  const ctx = canvas(img.width, h)
  ctx.drawImage(img, 0, 0)
  let pixels = new Uint32Array(ctx.getImageData(0, 0, img.width, h).data.buffer)
  if (edit) {
    pixels = edit(pixels)
    w = pixels.length / h / zCount
  }
  const stride = w * zCount
  const xyz = [],
    colors = []
  for (let z = 0; z < zCount; z++)
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = y * stride + z * w + x
        if (!pixels[i]) continue
        if (
          x &&
          x < w - 1 &&
          y &&
          y < h - 1 &&
          z &&
          z < zCount - 1 &&
          pixels[i + 1] &&
          pixels[i - 1] &&
          pixels[i + w] &&
          pixels[i - w] &&
          pixels[i + stride] &&
          pixels[i - stride]
        )
          continue
        xyz.push(x - (w - 1) * 0.5, y - (h - 1) * 0.5, z)
        colors.push(pixels[i])
      }
  return { points: new Float32Array(xyz), colors: new Uint32Array(colors) }
}
// Offsets from the 136 × 62 slice center. These match the generated axle arches.
const axles = {
  'vehicle-fc3s': [-42.5, 41.5, 24.5],
  'vehicle-fd3s': [-42.5, 41.5, 25],
  'vehicle-r32': [-42.5, 41.5, 25],
  'vehicle-s13': [-43.5, 40.5, 22.5],
  'vehicle-eg6': [-37.5, 35.5, 22.5],
  'vehicle-sileighty': [-42.5, 40.5, 23.5],
  'vehicle-evo3': [-42.5, 42.5, 24.5],
  'vehicle-sw20': [-39.5, 38.5, 23.5],
  'vehicle-ap1': [-41.5, 41.5, 23.5],
  'vehicle-gc8': [-42.5, 41.5, 24.5],
  'vehicle-ea11r': [-28.5, 30.5, 18],
  'vehicle-levin': [-41.5, 40.5, 23.5],
  'vehicle-ek9': [-38.5, 37.5, 23.5],
  'vehicle-evo4': [-43.5, 41.5, 25],
  'vehicle-sxe10': [-45.5, 42.5, 24.5],
}
// Stock GC8 wheels are gold; map only the rim, spoke and hub pixels.
const goldRims = new Map([
  [0xff886252, 0xff437188],
  [0xff57392d, 0xff4f86a6],
  [0xffaf9386, 0xff72b5cd],
])
export class Car {
  constructor(art, name, wheelName = name, visual = {}) {
    this.lights = visual.lights
    this.axles = axles[name] || [-42.5, 41.5, 23.5]
    const id = name.slice(8)
    const modified = profiles[id] && [visual.paint, visual.body, visual.tip, visual.decal, visual.lights].some(v => v && v !== 'stock')
    this.body = shell(art[name], 136, 62, 46, modified && ((px) => customize(px, id, visual, this.axles)))
    this.wheels = [0, 1, 2, 3].map((i) => shell(art[wheelName + i], 21, 9, 21))
    const alloy = alloys[visual.wheels]
    if (alloy || name === 'vehicle-gc8') {
      const rims = alloy ? new Map([...goldRims.keys()].map((key, i) => [key, tint(alloy[i])])) : goldRims
      for (const { colors } of this.wheels)
        for (let i = 0; i < colors.length; i++) colors[i] = rims.get(colors[i]) || colors[i]
    }
    this.c = canvas(96, 96)
    this.frame = this.c.createImageData(96, 96)
    this.pixels = new Uint32Array(this.frame.data.buffer)
    this.depth = new Float32Array(96 * 96)
  }
  render(angle, slip, distance, lit) {
    const cs = cos(angle),
      sn = sin(angle),
      wheel = this.wheels[Math.floor(Math.abs(distance) * 2.25) % 4]
    const pixels = this.pixels,
      depth = this.depth
    pixels.fill(0)
    depth.fill(-200)
    // Front wheels countersteer about their own pivots. A shared depth buffer
    // handles the arches as well as the moving suspension.
    function stamp(part, X, Y, yaw, roll) {
      const { points, colors } = part
      const ca = cos(yaw),
        sa = sin(yaw),
        dx = X * cs - Y * sn,
        dy = X * sn + Y * cs
      for (let i = 0, k = 0; i < colors.length; i++, k += 3) {
        const x = points[k],
          y = points[k + 1] + roll * (points[k + 2] - 14),
          z = points[k + 2] - roll * points[k + 1]
        const d = x * sa + y * ca + dy
        const u = round(47 + x * ca * 0.56 - y * sa * 0.56 + dx * 0.56),
          v = round(53 + d * 0.392 - z * 0.4)
        const index = v * 96 + u,
          front = d * 0.714 + z * 0.7
        if (front > depth[index]) {
          depth[index] = front
          pixels[index] = colors[i]
        }
      }
    }
    const [rear, front, track] = this.axles
    for (const x of [rear, front])
      for (const y of [-track, track]) stamp(wheel, x, y, angle - (x > 0 ? slip * 0.72 : 0), 0)
    stamp(this.body, 0, 0, angle, -slip * 0.13)
    for (let i = 97; i < 9119; i++) {
      if (depth[i] === -200) {
        if (depth[i - 1] > -200 || depth[i + 1] > -200 || depth[i - 96] > -200 || depth[i + 96] > -200)
          pixels[i] = 0xff1e0d06
      }
    }
    this.c.putImageData(this.frame, 0, 0)
    if (lit > 0.01) {
      this.c.globalCompositeOperation = 'source-atop'
      this.c.fillStyle = 'rgba(255,182,70,' + lit * 0.25 + ')'
      this.c.fillRect(0, 0, 96, 96)
      this.c.globalCompositeOperation = 'source-over'
    }
    return this.c.canvas
  }
}
