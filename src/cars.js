import { canvas, cos, sin, round } from './draw.js'

// Decode stacked layers once. Cull interior voxels; coordinates stay in local model space.
function shell(img, w, h, zCount) {
  if (img.width !== w * zCount || img.height !== h) throw new Error('Invalid sprite stack')
  const ctx = canvas(img.width, h)
  ctx.drawImage(img, 0, 0)
  const pixels = new Uint32Array(ctx.getImageData(0, 0, img.width, h).data.buffer)
  const xyz = [],
    colors = []
  for (let z = 0; z < zCount; z++)
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = y * img.width + z * w + x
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
          pixels[i + img.width] &&
          pixels[i - img.width]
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
}
// Only the GC8's wheel instances receive the warm alloy palette. The four
// snow textures and all of the other cars remain unchanged.
const goldRims = new Map([
  [0xff886252, 0xff437188],
  [0xff57392d, 0xff4f86a6],
  [0xffaf9386, 0xff72b5cd],
])
export class Car {
  constructor(art, name, wheelName = name) {
    this.body = shell(art[name], 136, 62, 46)
    this.wheels = [0, 1, 2, 3].map((i) => shell(art[wheelName + i], 21, 9, 21))
    if (name === 'vehicle-gc8') {
      for (const { colors } of this.wheels)
        for (let i = 0; i < colors.length; i++) colors[i] = goldRims.get(colors[i]) || colors[i]
    }
    this.axles = axles[name] || [-42.5, 41.5, 23.5]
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
