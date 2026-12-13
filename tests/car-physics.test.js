import test from 'node:test'
import assert from 'node:assert/strict'
import { bends, DT, FINISH, Race } from '../src/race.js'
import { features } from '../src/course.js'

const BASE = { speed: 1, acceleration: 1, grip: 1, drift: 1 }

function straight(physics, speed = 0) {
  const race = new Race(physics)
  Object.assign(race.player, { s: -10, speed })
  race.bot.s = -70
  return race
}

function advanceOnStraight(race, steps) {
  for (let i = 0; i < steps; i++) {
    race.player.s = -10
    race.drive(race.player, null, 0)
  }
  return race.player.speed
}

test('default and explicit baseline have identical outcomes; invalid tuning falls back safely', () => {
  const base = new Race()
  const explicit = new Race(BASE)
  const invalid = new Race({ speed: NaN, acceleration: Infinity, grip: 0, drift: 'fast' })
  assert.deepEqual(invalid.physics, BASE)
  for (const race of [base, explicit, invalid]) {
    for (let i = 0; i < 600; i++) race.tick()
  }
  assert.deepEqual(explicit, base)
  assert.deepEqual(invalid, base)
  const tuning = { speed: 1.04 }
  const tuned = new Race(tuning)
  tuning.speed = 1.2
  assert.equal(tuned.physics.speed, 1.04)
})

test('speed raises cruise target and acceleration changes launch but not cruise target', () => {
  const standard = straight()
  const fastLaunch = straight({ acceleration: 1.1 })
  const fastCruise = straight({ speed: 1.05 })
  assert.ok(advanceOnStraight(fastLaunch, 60) > advanceOnStraight(standard, 60) + 1)
  assert.ok(Math.abs(advanceOnStraight(fastLaunch, 1200) - 46) < 1e-6)
  assert.ok(Math.abs(advanceOnStraight(fastCruise, 1200) - 46 * 1.05) < 1e-6)
  const braking = straight({ acceleration: 1.1 }, 55)
  const stockBraking = straight(undefined, 55)
  assert.equal(advanceOnStraight(braking, 25), advanceOnStraight(stockBraking, 25))
})

test('grip reduces outward loss and preserves speed through a corner at an equal entry speed', () => {
  const turn = bends[0]
  const corner = (grip) => {
    const race = new Race({ grip })
    Object.assign(race.player, { s: turn.start + 12, speed: 36, lane: 0, cursor: features.length })
    race.bot.s = race.player.s - 60
    const entry = race.player.s
    for (let i = 0; i < 24; i++) {
      race.player.s = entry
      race.drive(race.player, turn, 1)
    }
    return race
  }
  const highGrip = corner(1.19)
  const stockGrip = corner(1)
  assert.ok(highGrip.player.speed > stockGrip.player.speed)
  assert.ok(Math.abs(highGrip.vx) < Math.abs(stockGrip.vx))
  const standard = straight(undefined, 22)
  const responsive = straight({ grip: 1.19 }, 22)
  standard.steer = responsive.steer = 1
  advanceOnStraight(standard, 1)
  advanceOnStraight(responsive, 1)
  assert.ok(responsive.vx > standard.vx)
})

test('drift adjusts timing tolerance, not straight speed', () => {
  const grade = (drift) => {
    const race = new Race({ drift })
    race.player.s = race.turn.end
    race.entry = 0.31
    race.aligned = race.turn.length * 0.85
    race.release()
    return race.last.grade
  }
  assert.equal(grade(0.92), 'GREAT')
  assert.equal(grade(1), 'GREAT')
  assert.equal(grade(1.12), 'PERFECT')
  const loose = straight({ drift: 1.12 })
  assert.equal(advanceOnStraight(loose, 80), advanceOnStraight(straight(), 80))
})

test('simulated clean drifts can win on balanced variants without changing rival tuning', () => {
  const setups = [
    { speed: 0.99, acceleration: 0.94, grip: 0.95, drift: 1.12 },
    BASE,
    { speed: 1.055, acceleration: 1.12, grip: 1.19, drift: 0.92 },
  ]
  const baseline = new Race()
  baseline.tick()
  const finishes = new Set()
  for (const setup of setups) {
    const race = new Race(setup)
    race.tick()
    assert.deepEqual(race.bot, baseline.bot)
    for (let frame = 1; frame < 145 / DT && !race.finish; frame++) {
      if (race.eta <= 0) {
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
    assert.ok(race.player.s >= FINISH)
    assert.ok(race.finish > 95 && race.finish < 116)
    assert.equal(race.report().rank, 'S')
    assert.equal(race.perfect, bends.length)
    finishes.add(race.finish)
  }
  assert.equal(finishes.size, setups.length)
})
