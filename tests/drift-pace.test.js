import assert from 'node:assert/strict'
import test from 'node:test'
import { COURSES } from '../src/course.js'
import { Race } from '../src/race.js'
import { vehicleById } from '../src/vehicles.js'

test('a tidy drift against the same model keeps the gap small on tight corners', () => {
  const stock = vehicleById('ae86').physics
  for (const course of Object.values(COURSES)) {
    const bend = course.bends.reduce((a, b) => Math.abs(a.angle) > Math.abs(b.angle) ? a : b)
    const race = new Race(stock, stock, course)
    race.index = bend.index
    const s = bend.start - 32
    const settings = { s, speed: 46, cursor: course.features.length }
    Object.assign(race.player, settings, { lane: -2 })
    Object.assign(race.bot, settings)
    while (race.player.s < bend.end && race.time < 12) {
      if (!race.down && race.player.s >= bend.start) {
        race.steer = bend.dir
        race.press()
      }
      race.tick()
    }
    assert.ok(race.player.s >= bend.end, course.id)
    assert.equal(race.hits, 0, course.id)
    assert.equal(race.last.grade, 'PERFECT', course.id)
    assert.ok(race.bot.s - race.player.s < 16, course.id)
    assert.ok(race.player.speed > 40, course.id)
    assert.equal(race.boost + race.nitro + race.player.pad, 0, course.id)
  }
})

test('holding a straight slide does not give extra engine speed', () => {
  const course = COURSES.find(course => course.id === 'akina')
  const straight = new Race(undefined, undefined, course)
  const slide = new Race(undefined, undefined, course)
  for (const r of [straight, slide]) {
    Object.assign(r.player, { s: 0, speed: 46, cursor: course.features.length })
    Object.assign(r.bot, { s: -100, cursor: course.features.length })
  }
  slide.press()
  slide.steer = 1
  for (let i = 0; i < 72; i++) {
    straight.tick()
    slide.tick()
  }
  assert.equal(slide.hits, 0)
  assert.ok(slide.drifting && slide.player.speed < straight.player.speed)
  assert.equal(slide.boost, 0)
})
