// Source-only check using the same Pillow dependency as the art generators.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { tuningSlots, tuneVehicle } from '../src/tuning.js'
import { World } from '../src/world.js'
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
const shells = new Set()
for (const name of names) {
  const model = visual => new Car(art, name, 'snow', visual)
  const stock = model({})
  // A new body must change the silhouette or geometry, not only the palette.
  const geometry = createHash('sha256').update(stock.body.points).digest('hex')
  assert.ok(!shells.has(geometry), name)
  shells.add(geometry)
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
  const world = Object.assign(Object.create(World.prototype), { carArt: art, garageModels: new Map() })
  const id = name.slice(8)
  const preview = visual => world.modelFor(id, visual)
  if (['levin', 'ek9', 'evo4', 'sxe10'].includes(id)) {
    const vehicle = VEHICLES.find(v => v.id === id)
    for (const slot of tuningSlots(id).filter(slot => slot.group === 'appearance'))
      for (const option of slot.options.slice(1)) {
        const { visual } = tuneVehicle(vehicle, { [slot.id]: option.id })
        const car = preview(visual)
        const n = Math.max(...[-Math.PI / 2, 0, .7, Math.PI / 2].map(angle => diff(stock, car, angle)))
        results.push({ name, slot: option.equipment, n })
      }
  }
  assert.equal(preview({}), preview({ decal: 'stock' }))
  assert.equal(diff(preview({ paint: 'violet' }), preview({ paint: 'violet', decal: 'stock' }), -.6), 0)
  for (const base of [{}, { paint: 'violet', body: 'wide' },
    ...(['ae86', 'fd3s'].includes(id) ? [{ paint: 'livery', body: 'special' }] : [])]) {
    const previous = [preview(base)]
    for (const decal of ['number', 'stripe', 'checker', 'bolt', 'duotone']) {
      const car = preview({ ...base, decal })
      assert.equal(car, preview({ ...base, decal }))
      assert.deepEqual(car.axles, stock.axles)
      assert.deepEqual(car.body.points, previous[0].body.points)
      const n = Math.min(...previous.map(other => diff(other, car, .6)))
      results.push({ name, slot: decal, n })
      previous.push(car)
    }
  }
  assert.equal(preview({}), preview({ lights: 'stock' }))
  for (const base of [{}, { body: 'duct', paint: 'amber', decal: 'bolt', tip: 'stacked' }]) {
    const plain = preview(base)
    assert.equal(diff(plain, preview({ ...base, lights: 'stock' }), .65), 0)
    for (const [lights, angle] of [['ice', Math.PI / 2], ['warm', Math.PI / 2], ['neon', 0], ['redtail', -Math.PI / 2]]) {
      const car = preview({ ...base, lights })
      assert.equal(car.lights, lights)
      assert.equal(car, preview({ ...base, lights }))
      results.push({ name, slot: lights, n: diff(plain, car, angle) })
      if (lights === 'warm') assert.ok(diff(car, preview({ ...base, lights: 'ice' }), angle) >= 4, name)
    }
  }
  for (const [body, angle] of [['fog', Math.PI / 2], ['wide', 0], ['duct', .7]]) {
    results.push({ name, slot: body, n: diff(stock, preview({ body }), angle) })
  }
  for (const tip of ['center', 'quad', 'twincenter', 'stacked']) {
    const a = model({ body: 'diffuser' }), b = model({ body: 'diffuser', tip })
    results.push({ name, slot: tip, n: diff(a, b, -Math.PI / 2) })
    if (tip === 'twincenter')
      for (const other of ['center', 'dual', 'quad'])
        assert.ok(diff(b, model({ body: 'diffuser', tip: other }), -Math.PI / 2) >= 4)
  }
}
for (const result of results) assert.ok(result.n >= 4, JSON.stringify(result))
console.log(results.length, 'vehicle/slot render checks passed')
