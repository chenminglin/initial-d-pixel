import assert from 'node:assert/strict'
import test from 'node:test'
import { createProgress, settleRace } from '../src/garage-economy.js'
import { Race } from '../src/race.js'
import { VEHICLES, randomRivals } from '../src/vehicles.js'
import { canPickVehicle, newVehicleUnlocks, unlockCondition, vehicleUnlocked } from '../src/vehicle-unlocks.js'

const available = progress => VEHICLES.filter(({ id }) => vehicleUnlocked(id, progress)).map(({ id }) => id)
const result = overrides => ({ finish: 110, place: 2, mode: 'duel', difficulty: 'easy', course: 'akina', perfect: 0, hits: 2, ...overrides })

test('fresh profiles only have four starter cars and all others show unlock conditions', () => {
  assert.deepEqual(available(createProgress()), ['ae86', 'fc3s', 'fd3s', 's13'])
  assert.deepEqual(available(undefined), ['ae86', 'fc3s', 'fd3s', 's13'])
  assert.equal(vehicleUnlocked('unknown', { finishes: 100 }), false)
  for (const { id } of VEHICLES) assert.equal(Boolean(unlockCondition(id)), !vehicleUnlocked(id))
})

test('one complete race adds EG6 without spending credits; unfinished races do not unlock cars', () => {
  const before = createProgress()
  const race = new Race()
  while (!race.finish && race.time < 140) race.tick()
  const { progress: after, reward } = settleRace(before, result({ finish: race.finish, place: race.report().place, hits: 1 }))
  assert.ok(race.finish > 0)
  assert.ok(reward >= 120)
  assert.deepEqual(newVehicleUnlocks(before, after).map(car => car.id), ['eg6'])
  assert.equal(after.credits, reward)
  assert.deepEqual(newVehicleUnlocks(after, createProgress(JSON.parse(JSON.stringify(after)))), [])
  assert.deepEqual(newVehicleUnlocks(before, settleRace(before, result({ finish: 0 })).progress), [])
})

test('varied driving unlocks cars sooner but ten ordinary finishes unlock the whole roster', () => {
  const win = settleRace(undefined, result({ place: 1 })).progress
  assert.ok(!vehicleUnlocked('r32', win))
  const second = settleRace(win, result({ place: 1 })).progress
  assert.ok(vehicleUnlocked('r32', second))
  const group = settleRace(undefined, result({ mode: 'group', place: 4 })).progress
  assert.ok(vehicleUnlocked('evo3', group))
  const clean = settleRace(undefined, result({ hits: 0 })).progress
  assert.ok(vehicleUnlocked('sw20', clean))
  let progress
  for (let i = 0; i < 10; i++) progress = settleRace(progress, result()).progress
  assert.equal(available(progress).length, VEHICLES.length)
})

test('opponents can use locked cars without swapping one into the player slot', () => {
  const match = { player: 'ae86', rival: 'gc8' }
  assert.equal(canPickVehicle('gc8', 'player', match), false)
  assert.equal(canPickVehicle('gc8', 'rival', match), true)
  assert.equal(canPickVehicle('ae86', 'rival', match), false)
  assert.equal(canPickVehicle('ae86', 'rival', { ...match, rival: 'fc3s' }), true)
  assert.deepEqual(randomRivals('ae86', 3, () => 0.999).map(car => car.id), ['sxe10', 'evo4', 'ek9'])
})

test('new drivers recognize old results and cost no credits, including fallback milestones', () => {
  const oldSave = { credits: 500, finishes: 2, wins: 1, group: 2, clean: 2 }
  const progress = createProgress(oldSave)
  for (const [id, fallback] of [['levin', 2], ['ek9', 4], ['evo4', 7], ['sxe10', 9]]) {
    assert.ok(vehicleUnlocked(id, progress), id)
    const before = createProgress({ finishes: fallback - 1, credits: 500 })
    assert.equal(vehicleUnlocked(id, before), false, id)
    const { progress: after, reward } = settleRace(before, result())
    assert.ok(newVehicleUnlocks(before, after).some(car => car.id === id), id)
    assert.equal(after.credits, before.credits + reward)
    assert.ok(vehicleUnlocked(id, createProgress(JSON.parse(JSON.stringify(after)))))
  }
  assert.equal(progress.credits, oldSave.credits)
})
