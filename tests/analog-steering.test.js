import assert from 'node:assert/strict'
import test from 'node:test'
import { Race } from '../src/race.js'
import { features } from '../src/course.js'

function run(steer, drift, s = 185, frames = 48) {
  const r = new Race()
  Object.assign(r.player, { lane: 0, s, speed: 35, cursor: features.length })
  Object.assign(r.bot, { s: s + 80, cursor: features.length })
  r.steer = steer
  if (drift) r.press()
  for (let i = 0; i < frames; i++) r.tick()
  assert.equal(r.hits, 0)
  return r
}

test('short, medium and full stick travel give distinct turns on both sides', () => {
  for (const dir of [-1, 1]) {
    const lanes = [0, 0.2, 0.5, 1].map(a => dir * run(dir * a, false, 0, 24).player.lane)
    for (let i = 1; i < lanes.length; i++) assert.ok(lanes[i] > lanes[i - 1])
  }
})

test('turn-in progressively offsets outward slip and bend penalties, with or without drift', () => {
  for (const drift of [false, true]) {
    const runs = [0.2, 0.5, 0.75, 1].map(a => run(a, drift))
    for (let i = 1; i < runs.length; i++) {
      assert.ok(runs[i].player.lane > runs[i - 1].player.lane)
      assert.ok(runs[i].player.speed > runs[i - 1].player.speed)
      if (drift) assert.ok(runs[i].aligned > runs[i - 1].aligned)
    }
  }
})

test('partial drift earns boost; countersteer redirects the slide without adding bend credit', () => {
  const r = run(0.75, true, 185, 65)
  const credit = r.aligned
  assert.ok(credit > 0 && r.vx > 0)
  r.steer = -0.5
  for (let i = 0; i < 28; i++) r.tick()
  assert.ok(r.vx < 0 && r.player.slip < 0)
  assert.equal(r.aligned, credit)
  r.release()
  assert.ok(r.boost > 0 && r.charge > 0)
})

test('tiny deflections cannot cash in residual drift slip', () => {
  const r = run(1, true, 185, 24)
  const { slideTime, aligned } = r
  assert.ok(slideTime > 0)
  r.steer = 0.1
  for (let i = 0; i < 72; i++) r.tick()
  assert.equal(r.slideTime, slideTime)
  assert.equal(r.aligned, aligned)
  r.release()
  assert.equal(r.charge, 0)
})
