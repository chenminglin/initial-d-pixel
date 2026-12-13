import assert from 'node:assert/strict'
import test from 'node:test'
import { Race } from '../src/race.js'
import { features } from '../src/course.js'

function at(s, speed = 36) {
  const race = new Race()
  Object.assign(race.player, { s, speed, lane: 0, cursor: features.length })
  Object.assign(race.bot, { s: s + 80, cursor: features.length })
  return race
}
function slide(race, frames, dir = 1) {
  race.steer = dir
  race.press()
  for (let i = 0; i < frames; i++) race.tick()
}

test('steering with drift held starts a slide on straights without a bend gate', () => {
  for (const s of [-5, 16, 92, 330]) {
    const race = at(s)
    assert.equal(race.inScoredTurn, false)
    race.press()
    race.steer = 1
    assert.equal(race.drifting, true)
    for (let i = 0; i < 72; i++) race.tick()
    assert.ok(race.player.slip > 0.4)
    race.release()
    assert.ok(race.boost > 0 && race.charge > 0, 'straight drift rewards')
    assert.equal(race.index, 0 + (s >= 250 ? 1 : 0), 'no bend score from the reward')
    assert.equal(race.drifting, false)
  }
})

test('button taps, steering alone, airborne input, wall hits, and cancel cannot farm drift rewards', () => {
  const tap = at(12)
  slide(tap, 12)
  tap.release()
  assert.equal(tap.charge, 0)
  const input = at(12)
  slide(input, 75, 0)
  input.release()
  assert.equal(input.charge, 0)
  const airborne = at(12)
  airborne.player.flight = 0.94
  slide(airborne, 75)
  assert.equal(airborne.drifting, false)
  airborne.release()
  assert.equal(airborne.charge, 0)
  const scrape = at(12)
  scrape.player.lane = 4.6
  slide(scrape, 90)
  assert.ok(scrape.hits > 0)
  scrape.release()
  assert.equal(scrape.charge, 0)
  const cancel = at(12)
  slide(cancel, 64)
  cancel.cancelDrift()
  cancel.release()
  assert.equal(cancel.charge, 0)
})
