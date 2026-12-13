import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { VEHICLES, DEFAULT_VEHICLE, vehicleById } from '../src/vehicles.js'
import { Race, DT, bends } from '../src/race.js'

test('six canon models have different, well-formed stack sprites and arcade profiles', async () => {
  const ids = ['ae86', 'fc3s', 'fd3s', 'r32', 's13', 'eg6']
  assert.deepEqual(VEHICLES.map((car) => car.id), ids)
  assert.equal(DEFAULT_VEHICLE, vehicleById('ae86'))
  assert.deepEqual(DEFAULT_VEHICLE.physics, new Race().physics)
  assert.equal(vehicleById('unknown'), undefined)
  const assets = new Set()
  const profiles = new Set()
  for (const car of VEHICLES) {
    const png = await readFile(new URL('../public/art/vehicle-' + car.id + '.png', import.meta.url))
    assert.equal(png.toString('ascii', 12, 16), 'IHDR')
    assert.equal(png.readUInt32BE(16), 136 * 46)
    assert.equal(png.readUInt32BE(20), 62)
    assert.equal(png.readUInt8(25), 6) // RGBA
    for (const value of Object.values(car.ratings)) assert.ok(value >= 1 && value <= 5)
    assets.add(png.toString('base64'))
    profiles.add(JSON.stringify(car.physics))
  }
  assert.equal(assets.size, ids.length)
  assert.equal(profiles.size, ids.length)
})

test('the six real roster profiles can all finish and win a clean run', () => {
  const times = new Set()
  for (const car of VEHICLES) {
    const race = new Race(car.physics)
    for (let i = 0; i < 145 / DT && !race.finish; i++) {
      if (race.turn && race.eta <= 0) {
        if (race.down) {
          race.steer = 0
          race.release()
        } else {
          race.steer = race.turn.dir
          race.press()
        }
      }
      race.tick()
    }
    assert.equal(race.hits, 0, car.id)
    assert.equal(race.perfect, bends.length, car.id)
    assert.equal(race.report().rank, 'S', car.id)
    times.add(race.finish.toFixed(2))
  }
  assert.equal(times.size, VEHICLES.length)
})
