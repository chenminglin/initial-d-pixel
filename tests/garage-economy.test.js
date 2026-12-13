import assert from 'node:assert/strict'
import test from 'node:test'
import {
  EQUIPMENT, createProgress, equipmentStatus, purchaseEquipment, settleRace,
} from '../src/garage-economy.js'
import { COURSES } from '../src/course.js'
import { Race } from '../src/race.js'
import { driftDriver } from './drive-strategy.js'

const loss = { finish: 119.25, mode: 'duel', difficulty: 'easy', place: 2, course: 'akina', perfect: 0, hits: 4 }
const jade = 'paint:jade'
const ids = EQUIPMENT.map(item => item.id)

test('shop IDs and metadata are stable, unique and immutable', () => {
  assert.ok(Object.isFrozen(EQUIPMENT))
  assert.deepEqual(ids, ['paint:jade', 'wheels:ice', 'body:ducktail', 'tip:titanium',
    'tires:touring', 'chassis:balanced', 'gears:mountain', 'exhaust:deep'])
  for (const item of EQUIPMENT) {
    assert.ok(Object.isFrozen(item))
    assert.equal(item.id, item.slot + ':' + item.option)
    assert.ok(['appearance', 'performance'].includes(item.category))
    assert.ok(item.name && item.description && item.requirement)
    assert.ok(Number.isSafeInteger(item.price) && item.price > 0)
    assert.equal(equipmentStatus(createProgress(), item), 'locked')
  }
})

test('fresh, legacy and damaged saves produce bounded, JSON-safe, independent progress', () => {
  const empty = createProgress()
  assert.deepEqual(empty, { credits: 0, finishes: 0, wins: 0, clean: 0, group: 0, hard: 0, courses: [], owned: [] })
  for (const bad of [null, false, 10, '42', [], { version: 1, cars: {} }, Object.create({ credits: 500 })]) {
    assert.deepEqual(createProgress(bad), empty)
  }
  const raw = { finishes: 2, credits: Infinity, wins: 4, clean: -3, group: '2', hard: 0.5,
    courses: ['akina', 'akina', 'nope', 'akagi', 'myogi'], owned: [jade, false, jade, 'engine:sport', '__proto__'] }
  const clean = createProgress(raw)
  assert.deepEqual(clean, { ...empty, finishes: 2, wins: 2, courses: ['akina', 'akagi'], owned: [jade] })
  assert.deepEqual(createProgress(JSON.parse(JSON.stringify(clean))), clean)
  clean.owned.length = 0
  assert.equal(raw.owned.length, 5)
  const capped = createProgress({ credits: Number.MAX_SAFE_INTEGER, finishes: Number.MAX_SAFE_INTEGER })
  const again = settleRace(capped, loss)
  assert.equal(again.reward, 0)
  assert.equal(again.progress.credits, capped.credits)
  assert.equal(again.progress.finishes, capped.finishes)
})

test('even an easy loss opens and funds a first purchase; buying is never automatic', () => {
  const p = createProgress()
  const first = settleRace(p, loss)
  assert.equal(first.reward, 120)
  assert.deepEqual(p, createProgress())
  assert.deepEqual(first.newUnlocks.map(item => item.id), [jade])
  assert.deepEqual(first.progress.owned, [])
  assert.equal(equipmentStatus(first.progress, EQUIPMENT[0]), 'available')
  const sale = purchaseEquipment(first.progress, jade)
  assert.equal(sale.status, 'purchased')
  assert.equal(sale.progress.credits, 20)
  assert.equal(first.progress.credits, first.reward)
  assert.equal(equipmentStatus(sale.progress, jade), 'owned')
  const repeat = purchaseEquipment(sale.progress, jade)
  assert.equal(repeat.status, 'owned')
  assert.deepEqual(repeat.progress, sale.progress)
  const next = settleRace(repeat.progress, loss)
  assert.deepEqual(next.newUnlocks.map(item => item.id), ['wheels:ice'])
  assert.deepEqual(next.progress.courses, ['akina'])
  assert.equal(equipmentStatus(next.progress, 'wheels:ice'), 'available')
  assert.equal(purchaseEquipment(next.progress, 'wheels:ice').status, 'insufficient')
  assert.equal(purchaseEquipment(next.progress, 'body:ducktail').status, 'locked')
  assert.equal(purchaseEquipment(next.progress, '__proto__').status, 'invalid')
  assert.equal(purchaseEquipment(next.progress, { id: jade, price: -100 }).status, 'invalid')
  assert.equal(next.progress.credits, 140)
})

test('unplayed and impossible results never award points or advance milestones', () => {
  const progress = createProgress({ credits: 500, finishes: 1 })
  for (const result of [null, undefined, {}, ...[
    { finish: 0 }, { finish: -1 }, { finish: NaN }, { finish: Infinity }, { finish: '99' },
    { mode: 'unknown' }, { place: 3 }, { place: 0 }, { mode: 'group', place: 5 }, { place: 1.5 },
    { course: 'elsewhere' }, { difficulty: 'expert' }, { hits: -1 }, { hits: undefined },
    { perfect: 19 }, { perfect: undefined }, { perfect: -1 }, { perfect: 1.1 },
  ].map(patch => ({ ...loss, ...patch }))]) {
    assert.deepEqual(settleRace(progress, result), { progress, reward: 0, newUnlocks: [] })
  }
})

test('progress milestones work independently, only notify once, and respect rank and difficulty', () => {
  const bonus = patch => settleRace(null, { ...loss, ...patch }).reward
  assert.ok(bonus({ difficulty: 'hard' }) > bonus({ difficulty: 'normal' }))
  assert.ok(bonus({ difficulty: 'normal' }) > bonus({ difficulty: 'easy' }))
  assert.ok(bonus({ perfect: 5 }) > bonus({ perfect: 0 }))
  assert.ok(bonus({ hits: 0 }) > bonus({ hits: 1 }))
  assert.deepEqual([1, 2, 3, 4].map(place => bonus({ mode: 'group', place })), [180, 150, 135, 120])
  let p = createProgress()
  const unlocks = []
  for (const course of COURSES) {
    const round = settleRace(p, { ...loss, difficulty: 'hard', course, mode: 'group', place: 1, hits: 0 })
    unlocks.push(...round.newUnlocks.map(item => item.id))
    p = round.progress
  }
  assert.deepEqual(unlocks.sort(), [...ids].sort())
  assert.equal(p.wins, 3)
  assert.equal(p.clean, 3)
  assert.equal(p.hard, 3)
  assert.equal(p.group, 3)
  assert.deepEqual(settleRace(p, loss).newUnlocks, [])
  for (const item of EQUIPMENT) {
    const bought = purchaseEquipment({ ...p, credits: item.price }, item.id)
    assert.equal(bought.status, 'purchased')
    assert.equal(bought.progress.credits, 0)
  }
})

test('live race results feed settlement in duel and four-car modes across all tracks', () => {
  let progress = createProgress()
  for (const [index, course] of COURSES.entries()) {
    const mode = index ? 'group' : 'duel'
    const race = new Race(undefined, index ? [{}, {}, {}] : undefined, course, ['easy', 'normal', 'hard'][index])
    const drive = driftDriver(0, 1, true)
    while (!race.finish && race.time < 140) {
      drive(race)
      race.tick()
    }
    const { finish, difficulty, perfect, hits } = race
    const result = settleRace(progress, { finish, place: race.report().place, mode, difficulty, course, perfect, hits })
    assert.ok(result.reward >= 120 && result.reward <= 280)
    progress = result.progress
  }
  assert.equal(progress.finishes, 3)
  assert.equal(progress.group, 2)
  assert.equal(progress.hard, 1)
  assert.equal(progress.courses.length, 3)
})
