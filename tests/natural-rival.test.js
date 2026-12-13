import assert from 'node:assert/strict'
import test from 'node:test'
import { bends, Race } from '../src/race.js'
import { features } from '../src/course.js'

const output = (race) => [race.bot.s, race.bot.speed, race.bot.pad, race.bot.cooldown, race.bot.braking]

function putAt(s, speed, offset, cursor = features.length) {
  const race = new Race()
  Object.assign(race.bot, { s, speed, cursor })
  Object.assign(race.player, { s: s + offset, speed, cursor })
  return race
}

test('rival speed and boost do not depend on a distant player ahead or behind', () => {
  const ahead = putAt(190, 42, 65)
  const behind = putAt(190, 42, -65)
  for (let i = 0; i < 180; i++) {
    ahead.tick()
    behind.tick()
    assert.deepEqual(output(ahead), output(behind))
    assert.equal(ahead.bot.pad, 0)
    assert.equal(ahead.bot.cooldown, 0)
  }
})

test('rival brakes before the corner and accelerates on exit', () => {
  const b = bends[0]
  const entry = putAt(b.start - 13, 47.4, -75)
  entry.tick()
  assert.ok(entry.bot.braking)
  assert.ok(entry.bot.speed < 47.4)
  const exit = putAt(b.end + 2, 35, -75)
  exit.tick()
  assert.equal(exit.bot.braking, false)
  assert.ok(exit.bot.speed > 35)
})
test('real track pad boosts the rival progressively instead of instantly changing its speed', () => {
  const i = features.findIndex(({ kind, side }) => kind === 'turbo' && side === 0)
  const { s } = features[i]
  const rival = putAt(s - 0.1, 46, -60, i)
  rival.tick()
  assert.ok(rival.bot.pad > 1)
  assert.ok(rival.bot.speed < 47)
  const initial = rival.bot.speed
  for (let i = 0; i < 24; i++) rival.tick()
  assert.ok(rival.bot.speed > initial + 2)
})
