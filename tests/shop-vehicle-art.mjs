// Source-only check using the same Pillow dependency as the art generators.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { Car } from '../src/cars.js'
import { VEHICLES } from '../src/vehicles.js'

const names = VEHICLES.map(({ id }) => 'vehicle-' + id)
const art = {}
for (const key of [...names, 'snow0', 'snow1', 'snow2', 'snow3']) {
  const rgba = execFileSync('python3', ['-c',
    'import sys; from PIL import Image; sys.stdout.buffer.write(Image.open(sys.argv[1]).convert("RGBA").tobytes())',
    'public/art/' + key + '.png'], { maxBuffer: 2000000 })
  const width = key.startsWith('snow') ? 21 * 21 : 136 * 46
  art[key] = { width, height: rgba.length / (4 * width), data: new Uint8ClampedArray(rgba) }
}

// Car.render writes its own depth and colour buffers; stub only the canvas I/O.
globalThis.document = {
  createElement: () => ({
    getContext: () => ({
      drawImage(img) { this.img = img },
      getImageData() { return this.img },
      createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
      putImageData() {},
    }),
  }),
}
const results = []
for (const name of names) {
  const model = visual => new Car(art, name, 'snow', visual)
  const stock = model({})
  const diff = (a, b, angle) => {
    for (const car of [a, b]) car.render(angle, 0, 0, 0)
    return a.pixels.reduce((n, color, i) => n + Number(color !== b.pixels[i]), 0)
  }
  for (const [slot, first, second, angle] of [
    ['paint', 'amber', 'violet', -.7], ['wheels', 'mint', 'crimson', 0],
    ['body', 'canards', 'diffuser', 0], ['tip', 'center', 'quad', -Math.PI / 2],
  ]) {
    const a = model({ [slot]: first }), b = model({ [slot]: second })
    const n = Math.min(diff(stock, a, angle), diff(stock, b, angle), diff(a, b, angle))
    results.push({ name, slot, n })
  }
  for (const tip of ['center', 'quad']) {
    const a = model({ body: 'diffuser' }), b = model({ body: 'diffuser', tip })
    results.push({ name, slot: tip, n: diff(a, b, -Math.PI / 2) })
  }
}
for (const result of results) assert.ok(result.n >= 4, JSON.stringify(result))
console.log(results.length, 'vehicle/slot render checks passed')
