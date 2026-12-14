import assert from 'node:assert/strict'
import test from 'node:test'
import { COURSES } from '../src/course.js'
import { Race } from '../src/race.js'
import { vehicleById } from '../src/vehicles.js'
import { driftDriver } from './drive-strategy.js'

const levels = ['easy', 'normal', 'hard']
const field = ['fc3s', 'fd3s', 'r32'].map(id => vehicleById(id).physics)

test('unset and invalid difficulties preserve the original pace', () => {
  const original = new Race()
  for (const value of [undefined, null, 'normal', 'toString', 'unknown']) {
    const race = new Race(undefined, undefined, undefined, value)
    assert.equal(race.difficulty, 'normal')
    assert.deepEqual(race.rivalProfiles, original.rivalProfiles)
  }
})

test('difficulty never changes rival speed based on a player ahead or behind', () => {
  for (const difficulty of levels) {
    for (const group of [false, true]) {
      const runs = [75, -75].map(gap => {
        const race = new Race(undefined, group ? field : undefined, undefined, difficulty)
        Object.assign(race.player, { s: 190 + gap, speed: 42 })
        race.bots.forEach((bot, i) => Object.assign(bot, {
          s: 190 - 17 * i, speed: 42, cursor: race.course.features.length,
        }))
        return race
      })
      for (let i = 0; i < 120; i++) {
        runs.forEach(race => race.tick())
        assert.deepEqual(...runs.map(race => race.bots.map(bot => [bot.s, bot.speed, bot.pad])))
        assert.ok(runs[0].bots.every(bot => bot.pad === 0))
      }
      assert.deepEqual(runs[0].physics, new Race().physics)
    }
  }
})

test('all courses and race formats have separated AI paces; hard is beatable in a clean AE86 run', () => {
  for (const course of COURSES) {
    for (const opponents of [undefined, field]) {
      const times = levels.map(difficulty => {
        const race = new Race(vehicleById('ae86').physics, opponents, course, difficulty)
        const drive = driftDriver(0, 1, true)
        while (!race.finish && race.time < 150) {
          drive(race)
          race.tick()
        }
        assert.ok(race.finish > 0)
        assert.equal(race.hits, 0)
        if (difficulty === 'hard') assert.equal(race.report().win, true, course.id + (opponents ? ' group' : ' duel'))
        return race.rivalFinish
      })
      assert.ok(times[0] - times[1] >= 8, course.id)
      assert.ok(times[1] - times[2] >= 3, course.id)
    }
  }
})
