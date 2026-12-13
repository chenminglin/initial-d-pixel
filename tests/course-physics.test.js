import test from 'node:test'
import assert from 'node:assert/strict'
import { COURSES, DEFAULT_COURSE, courseById } from '../src/course.js'
import { Race, FINISH, bends, road } from '../src/race.js'
import { vehicleById, VEHICLES } from '../src/vehicles.js'
import { driftDriver } from './drive-strategy.js'

const additional = ['akagi', 'myogi'].map(courseById)
const field = ['fc3s', 'fd3s', 'r32'].map(id => vehicleById(id).physics)

test('concurrent races keep their own geometry, bend progress and pickup cursors', () => {
  assert.equal(new Race().course, DEFAULT_COURSE)
  assert.equal(DEFAULT_COURSE.id, 'akina')
  assert.equal(DEFAULT_COURSE.road, road)
  assert.equal(DEFAULT_COURSE.bends, bends)
  assert.equal(DEFAULT_COURSE.finish, FINISH)
  const races = COURSES.map(course => new Race(undefined, undefined, course))
  for (const r of races) {
    r.player.s = r.course.features[0].s - 0.1
    r.player.speed = 36
  }
  for (const [i, r] of races.entries()) {
    r.tick()
    assert.equal(r.turn, COURSES[i].bends[0])
    assert.equal(r.player.cursor, 1)
    assert.equal(r.pickup.kind, 'turbo')
    assert.ok(races.slice(i + 1).every(other => !other.player.cursor))
  }
})

for (const course of additional) {
  test(course.id + ': continuous road, no crossings, and safe split geometry', () => {
    const points = []
    for (let s = course.grid; s <= course.finish; s += 4) {
      const p = course.road(s)
      const prev = points.at(-1)
      if (prev) assert.ok(Math.abs(Math.hypot(p.x - prev.x, p.y - prev.y) - 4) < 0.02)
      // Leave room for both shoulders and the diverging lanes. A crossing
      // between samples would also put at least two samples within 4 m.
      for (let i = 0; i <= points.length - 12; i++) {
        const dx = p.x - points[i].x, dy = p.y - points[i].y
        if (dx * dx + dy * dy < 30 ** 2) assert.fail('road too close at ' + s)
      }
      points.push(p)
    }
    assert.equal(course.zone(course.finish).type, 'town')
    for (const { start, end, fast } of course.splits) {
      assert.ok(!course.bends.some(turn => turn.start < end && turn.end > start))
      assert.ok(Math.abs(course.laneAt(start + 65, 3)) > 7)
      for (const side of [-fast, fast]) {
        const r = new Race(undefined, undefined, course)
        const s = start + 65
        Object.assign(r.player, { s, speed: 40, lane: 3 * side, cursor: course.features.findIndex(f => f.s === s) })
        r.tick()
        assert.equal(r.pickup.kind, side === fast ? 'turbo' : 'charge')
      }
    }
  })

  for (const opponents of [undefined, field]) {
    test(course.id + (opponents ? ' group' : ' duel') + ': idle loses; all cars can win cleanly', () => {
      const idle = new Race(undefined, opponents, course)
      while (!idle.finish && idle.time < 130) idle.tick()
      assert.ok(idle.finish && !idle.report().win)
      assert.equal(idle.report().place, idle.bots.length + 1)
      assert.ok(idle.standings().every(row => !row.projected && row.finish > 0))
      for (const v of VEHICLES) {
        const race = new Race(v.physics, opponents, course)
        const drive = driftDriver(0, 1, true)
        while (!race.finish && race.time < 130) {
          drive(race)
          race.tick()
        }
        assert.ok(race.finish && race.player.s >= course.finish && race.player.s < course.finish + 1)
        assert.equal(race.hits, 0, v.id)
        assert.equal(race.perfect, course.bends.length, v.id)
        assert.equal(race.report().rank, 'S', v.id)
        assert.ok(race.standings().slice(1).every(row => row.projected && row.finish > race.finish))
        // Real traffic changes which side pads a driver hits. Continue
        // from this exact field, not the independent idle run above.
        const continuation = new Race(undefined, opponents, course)
        continuation.time = race.time
        continuation.bots.forEach((bot, i) => Object.assign(bot, race.bots[i], { side: 0 }))
        while (!continuation.rivalFinish && continuation.time < 130) continuation.tick()
        assert.equal(continuation.rivalFinish, race.rivalFinish, v.id)
      }
    })
  }
}
