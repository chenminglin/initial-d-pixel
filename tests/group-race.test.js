import test from 'node:test'
import assert from 'node:assert/strict'
import { Race, DT, FINISH } from '../src/race.js'
import { features, GRID, laneAt } from '../src/course.js'
import { vehicleById } from '../src/vehicles.js'
import { driftDriver } from './drive-strategy.js'

const rivals = ['fc3s', 'fd3s', 'r32'].map(id => vehicleById(id).physics)
const group = () => new Race(undefined, rivals)

test('four cars start in staggered pairs; identifiers stay in roster order as places change', () => {
  const r = group()
  assert.equal(r.bot, r.bots[0])
  const cars = [r.player, ...r.bots]
  assert.deepEqual(cars.map(car => car.s), [GRID, GRID, GRID - 8, GRID - 8])
  assert.equal(new Set(cars.map(car => [car.s, car.lane].join(':'))).size, 4)
  assert.deepEqual(r.standings(), cars.map((_, index) => ({ index, rank: index + 1, finish: 0, projected: false })))
  r.tick()
  assert.ok(r.bots[2].speed > r.bots[1].speed && r.bots[1].speed > r.bots[0].speed)
  r.bots[2].s = 60
  assert.equal(r.standings()[0].index, 3)
  assert.equal(r.bots[2], cars[3])
})

test('actual crossings use sub-frame times; remaining cars finish on copies in the right order', () => {
  const r = group()
  const cars = [r.player, ...r.bots]
  for (const [i, distance] of [0.2, 36, 0.1, 9].entries()) {
    Object.assign(cars[i], { s: FINISH - distance, speed: 42, cursor: features.length })
  }
  r.tick()
  const rows = r.standings()
  assert.deepEqual(rows.map(x => x.index), [2, 0, 3, 1])
  assert.deepEqual(rows.map(x => x.projected), [false, false, true, true])
  assert.ok(rows[0].finish > 0 && rows[1].finish < DT && rows[2].finish > DT)
  assert.equal(r.rivalFinish, rows[0].finish)
  assert.equal(r.report().place, 2)
  assert.ok(!r.report().win && r.report().delta < 0)
  assert.ok(r.bots[0].s < FINISH && r.bots[2].s < FINISH)
  const continued = group()
  continued.time = r.time
  continued.bots.forEach((car, i) => Object.assign(car, r.bots[i]))
  while (!continued.botFinishes[0] && continued.time < 3) continued.tick()
  assert.deepEqual(continued.botFinishes.slice(2), r.botFinishes.slice(2))
  assert.equal(continued.botFinishes[0], r.botFinishes[0])
  r.tick()
  assert.deepEqual(r.standings(), rows)
})

test('full field stays separated, idle loses, clean drift wins; none get artificial boosts', () => {
  for (const active of [false, true]) {
    const r = group()
    const cars = [r.player, ...r.bots]
    const drive = driftDriver(0, 1, true)
    while (!r.finish && r.time < 130) {
      if (active) drive(r)
      r.tick()
      for (const [i, a] of cars.entries()) {
        if (i) assert.equal(a.cooldown, 0)
        for (let j = i + 1; j < cars.length; j++) {
          const b = cars[j]
          if (Math.abs(a.s - b.s) < 5.6) assert.ok(Math.abs(laneAt(a.s, a.lane) - laneAt(b.s, b.lane)) > 2.2)
        }
      }
    }
    assert.ok(r.finish)
    assert.equal(r.report().place, active ? 1 : 4)
    assert.equal(r.report().win, active)
    const rows = r.standings()
    assert.equal(rows.filter(row => row.projected).length, active ? 3 : 0)
    assert.ok(rows.every((row, i) => row.finish > (i ? rows[i - 1].finish : 0)))
    assert.equal(r.rivalFinish, Math.min(...r.botFinishes))
  }
})

test('single opponents retain baseline and finish fields with and without an explicit profile', () => {
  for (const rival of [undefined, rivals[1]]) {
    const r = new Race(undefined, rival)
    assert.deepEqual(r.bots, [r.bot])
    while (!r.finish && r.time < 130) r.tick()
    assert.ok(Math.abs(r.rivalFinish - 104.20060857250937) < 1e-7)
    assert.equal(r.report().place, 2)
    assert.deepEqual(r.standings()[0], { index: 1, rank: 1, finish: r.rivalFinish, projected: false })
  }
})
