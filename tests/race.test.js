import { driftDriver } from './drive-strategy.js'
import test from 'node:test'
import {
  GRID,
  features,
  zone,
  zones,
  splits,
  separation,
  laneAt,
  sweep,
  jumpHeight,
} from '../src/course.js'
import assert from 'node:assert/strict'
import { Race, FINISH, DT, road, bends, format } from '../src/race.js'

function run(start, hold = false, end = 1, useNitro = false) {
  const r = new Race()
  const drive = driftDriver(start, end, useNitro)
  let passed = false
  if (hold) r.press()
  while (!r.finish) {
    if (!hold) drive(r)
    r.tick()
    assert.ok(r.time < 160)
    if (r.player.s > r.bot.s) passed = true
  }
  return { r, passed }
}
test('18 scored turns, varied terrain and a continuous road', () => {
  assert.equal(bends.length, 18)
  assert.equal(new Set(zones.map((z) => z.type)).size, 6)
  assert.equal(zone(2200).type, 'tunnel')
  assert.ok(sweep(1080) * sweep(1160) < 0)
  assert.equal(bends.slice(12, 17).filter((b) => Math.abs(b.angle) > 2.6).length, 5)
  for (let s = 0; s < FINISH; s += 0.5) {
    const a = road(s),
      b = road(s + 0.5)
    assert.ok(Math.abs(Math.hypot(b.x - a.x, b.y - a.y) - 0.5) < 0.002)
    assert.ok(Math.abs(b.h - a.h) < 0.04)
  }
})
test('turns are graded for free-slide coverage, not entry and release timestamps', () => {
  for (const [start, end, expected] of [
    [-0.18, 1.12, 'PERFECT'],
    [0, 0.82, 'PERFECT'],
    [0.28, 0.9, 'GREAT'],
    [0.51, 0.83, 'GOOD'],
    [0.72, 0.81, 'MISS'],
  ]) {
    const r = new Race()
    const drive = driftDriver(start, end)
    while (r.index === 0) {
      r.player.lane = 0 // isolate coverage; wall contact is exercised separately
      drive(r)
      r.tick()
    }
    assert.equal(r.last.grade, expected)
    assert.equal(r.index, 1)
  }
})
test('18 perfect drifts and timely nitro overtake the rival; finish stays stable', () => {
  const { r, passed } = run(0, false, 1, true)
  assert.equal(r.perfect, 18)
  assert.equal(r.longest, 18)
  assert.ok(passed && r.report().win)
  assert.equal(r.report().rank, 'S')
  assert.ok(r.finish > 95 && r.finish < 112)
  const t = r.time
  r.tick()
  assert.equal(t, r.time)
  assert.ok(t - r.finish <= DT)
  assert.equal(format(121.128), '02:01.12')
})
test('normal pace is about two minutes; sustained press and idle both lose', () => {
  const { r } = run(0.12, false, 0.81)
  assert.ok(r.finish > 95 && r.finish < 125)
  assert.equal(r.report().rank, 'A')
  for (const hold of [true, false]) {
    const { r } = run(Infinity, hold)
    assert.ok(!r.report().win && r.report().delta < 0)
    assert.equal(r.perfect, 0)
    assert.equal(r.index, 18)
  }
})
test('holding without steering does not score either turn or trigger a boost', () => {
  const r = new Race()
  while (r.eta > 0) r.tick()
  r.press()
  while (r.index < 2) r.tick()
  r.release()
  assert.equal(r.index, 2)
  assert.equal(r.last.grade, 'MISS')
  assert.equal(r.drifting, false)
})
test('left and right change the line, release coasts and wall contact slows the car', () => {
  const r = new Race()
  while (r.time < 2) r.tick()
  const x = r.player.lane
  r.steer = 1
  for (let i = 0; i < 36; i++) r.tick()
  assert.ok(r.player.lane > x + 1)
  let beforeHit = r.player.speed
  r.steer = -1
  for (let i = 0; i < 48; i++) r.tick()
  assert.ok(r.player.lane < x)
  while (!r.hits && r.time < 4) {
    beforeHit = r.player.speed
    r.tick()
  }
  assert.equal(r.hits, 1)
  assert.ok(r.player.speed < beforeHit * 0.8)
  // Isolate coasting on level pavement from the first banked sweeper.
  r.steer = 0
  r.player.s = 0
  r.player.speed = 18
  for (let i = 0; i < 80; i++) r.tick()
  assert.ok(Math.abs(r.vx) < 0.1)
})
test('holding drift without steering cannot score and a wrong turn hits the rail', () => {
  for (const steer of [0, -1]) {
    const r = new Race()
    while (r.eta > 0) r.tick()
    r.steer = steer
    r.press()
    while (r.index === 0) r.tick()
    r.release()
    assert.equal(r.last.grade, 'MISS')
    assert.equal(r.charge, 0)
    assert.ok(r.hits > 0)
  }
})
test('two clean drifts charge nitro and it is faster than the automatic mini boost', () => {
  const r = new Race()
  r.spray()
  assert.equal(r.nitro, 0)
  let cruise = 0
  const steer = driftDriver()
  while (r.index < 2 || r.down) {
    steer(r)
    r.tick()
    cruise = Math.max(cruise, r.player.speed)
  }
  assert.ok(cruise > 57)
  assert.equal(r.charge, 1)
  r.spray()
  assert.equal(r.charge, 0)
  for (let i = 0; i < 100; i++) r.tick()
  assert.ok(r.player.speed > 65)
  const remaining = r.nitro
  r.spray()
  assert.equal(r.nitro, remaining)
})

test('both front bumpers start behind the stripe, at equal distance, including restart', () => {
  for (const r of [new Race(), new Race()]) {
    assert.equal(r.player.s, r.bot.s)
    assert.equal(r.player.lane, -r.bot.lane)
    for (const car of [r.player, r.bot]) {
      assert.equal(car.s, GRID)
      assert.ok(car.s + 2.36 < 0)
      assert.equal(car.speed, 0)
    }
  }
})
function approach(s, side) {
  const r = new Race()
  Object.assign(r.player, {
    s: s - 0.1,
    lane: side * 3,
    speed: 46,
    cursor: features.findIndex((f) => f.s >= s),
  })
  r.bot.s = s - 50
  r.tick()
  return r
}
test('each fork has separate paved branches and distinct rewards without double triggering', () => {
  for (const f of splits) {
    const s = f.start + 65
    assert.equal(separation(f.start), 0)
    assert.equal(separation(f.end), 0)
    assert.ok(laneAt(s, 3) - laneAt(s, -3) > 13)
    const fast = approach(s, f.fast),
      energy = approach(s, -f.fast)
    assert.ok(fast.player.pad > 0 && fast.player.speed > 55)
    assert.equal(energy.charge, 0.5)
    assert.equal(energy.player.pad, 0)
    for (const r of [fast, energy]) {
      r.steer = -Math.sign(r.player.lane)
      for (let i = 0; i < 90; i++) r.tick()
      assert.equal(r.collected, 1)
      assert.ok(r.player.lane * r.steer < 0)
    }
  }
})
test('cars on the same side of an island cannot push each other across it', () => {
  for (const side of [-1, 1]) {
    const r = new Race()
    r.player.s = r.bot.s = 570
    r.player.lane = 2 * side
    r.bot.lane = 2.2 * side
    r.tick()
    assert.ok(r.player.lane * side > 0 && r.bot.lane * side > 0)
    assert.ok(Math.abs(r.player.lane - r.bot.lane) >= 2.89)
  }
})
test('ramps respect lane choice, launch and land', () => {
  const f = features.find((f) => f.kind === 'jump' && f.side)
  const jump = approach(f.s, f.side),
    bypass = approach(f.s, -f.side)
  assert.equal(jumpHeight(bypass.player), 0)
  for (let i = 0; i < 56; i++) jump.tick()
  assert.ok(jumpHeight(jump.player) > 3.6)
  for (let i = 0; i < 60; i++) jump.tick()
  assert.equal(jumpHeight(jump.player), 0)
})
