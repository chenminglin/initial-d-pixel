import { driftDriver } from './drive-strategy.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { VEHICLES, DEFAULT_VEHICLE, vehicleById, rivalVehicleFor, randomRivals } from '../src/vehicles.js'
import { Race, DT, bends } from '../src/race.js'

test('sixteen models have different, well-formed stack sprites and arcade profiles', async () => {
  const ids = ['ae86', 'fc3s', 'fd3s', 'r32', 's13', 'eg6', 'sileighty', 'evo3', 'sw20', 'ap1', 'gc8', 'ea11r', 'levin', 'ek9', 'evo4', 'sxe10']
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

test('the full roster of cars can all finish and win a clean run', () => {
  const times = new Set()
  for (const car of VEHICLES) {
    const race = new Race(car.physics)
    const drive = driftDriver(0, 1, true)
    for (let i = 0; i < 145 / DT && !race.finish; i++) {
      drive(race)
      race.tick()
    }
    assert.equal(race.hits, 0, car.id)
    assert.equal(race.perfect, bends.length, car.id)
    assert.equal(race.report().rank, 'S', car.id)
    times.add(race.finish.toFixed(2))
  }
  assert.equal(times.size, VEHICLES.length)
})

test('every distinct driver from the roster is selectable as an opponent', () => {
  for (const p of VEHICLES) {
    for (const rival of VEHICLES) {
      const chosen = rivalVehicleFor(p.id, rival.id)
      if (rival === p) assert.notEqual(chosen, p)
      else assert.equal(chosen, rival)
    }
    assert.equal(rivalVehicleFor(p.id, 'missing'), rivalVehicleFor(p.id))
  }
})

test('random groups never contain the player or repeat an opponent', () => {
  for (const player of VEHICLES) {
    const first = randomRivals(player.id, 3, () => 0)
    const last = randomRivals(player.id, 3, () => 0.9999)
    for (const draw of [first, last]) {
      assert.equal(new Set(draw).size, 3)
      assert.ok(!draw.includes(player))
    }
    assert.notDeepEqual(first, last)
  }
})

test('additional drivers have individual engine timbres and gearing rather than the fallback voice', async () => {
  const { engineVoice } = await import('../src/audio.js')
  const { EngineAudioDrive } = await import('../src/engine-audio-drive.js')
  const ids = ['ae86', 'levin', 'ek9', 'evo4', 'sxe10']
  assert.equal(new Set(ids.map(id => JSON.stringify(engineVoice(id)))).size, ids.length)
  assert.equal(new Set(ids.map(id => new EngineAudioDrive(id).limits[2])).size, ids.length)
})
