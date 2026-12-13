import assert from 'node:assert/strict'
import test from 'node:test'
import { bends, Race } from '../src/race.js'
import { features } from '../src/course.js'
import { VEHICLES, vehicleById } from '../src/vehicles.js'
import { driftDriver } from './drive-strategy.js'

const fd = vehicleById('fd3s').physics

function sample(spec, s, speed, gap = -100) {
  const race = new Race(undefined, spec)
  Object.assign(race.bot, { s, speed, cursor: features.length })
  Object.assign(race.player, { s: s + gap, speed, cursor: features.length })
  for (let i = 0; i < 24; i++) race.tick()
  return race.bot
}

test('FD3S, omitted and invalid rival parameters retain original pace', () => {
  const original = new Race()
  const explicit = new Race(undefined, fd)
  const invalid = new Race(undefined, { speed: NaN, acceleration: Infinity, grip: -1, drift: '1' })
  while (!original.rivalFinish && original.time < 110) {
    original.tick()
    explicit.tick()
    invalid.tick()
    if (original.bot.cursor !== explicit.bot.cursor) assert.fail('changed pickup timing')
  }
  assert.ok(Math.abs(original.rivalFinish - 104.20060857250937) < 1e-7)
  for (const race of [explicit, invalid]) {
    assert.deepEqual(race.bot, original.bot)
    assert.equal(race.rivalFinish, original.rivalFinish)
  }
})

test('rival stats affect launch, cruise, corner grip and slide attitude independently', () => {
  assert.ok(sample({ acceleration: 0.94 }, 0, 0).speed < sample(fd, 0, 0).speed)
  assert.ok(sample({ speed: 0.985 }, 0, 49.5).speed < sample(fd, 0, 49.5).speed)
  const bend = bends.find(b => Math.abs(b.angle) > 2.8)
  const s = bend.start + bend.length * 0.45
  const ref = sample(fd, s, 40)
  assert.ok(sample({ grip: 1.19 }, s, 40).speed > ref.speed)
  const drift = sample({ drift: 1.12 }, s, 40)
  assert.ok(Math.abs(drift.slip) > Math.abs(ref.slip))
  assert.equal(drift.speed, ref.speed)
  assert.deepEqual(sample({ drift: 1.12 }, s, 40, 100), drift)
})

test('all selected opponents have distinct, beatable pace and consistent predicted finishes', () => {
  const finishes = new Set()
  for (const car of VEHICLES) {
    const idle = new Race(undefined, car.physics)
    const clean = new Race(undefined, car.physics)
    const drive = driftDriver(0, 1, true)
    while (!idle.rivalFinish && idle.time < 115) idle.tick()
    while (!clean.finish && clean.time < 115) {
      drive(clean)
      clean.tick()
    }
    assert.ok(idle.rivalFinish > 103 && idle.rivalFinish < 110, car.id)
    assert.ok(clean.finish && clean.report().win && !clean.hits, car.id)
    assert.equal(clean.rivalFinish, idle.rivalFinish, car.id)
    finishes.add(idle.rivalFinish.toFixed(2))
  }
  assert.equal(finishes.size, VEHICLES.length)
})
