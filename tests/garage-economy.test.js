import assert from 'node:assert/strict'
import test from 'node:test'
import {
  EQUIPMENT, LEGACY_FREE_EQUIPMENT_IDS, NEW_EQUIPMENT_IDS, createProgress, equipmentStatus, purchaseEquipment, settleRace,
} from '../src/garage-economy.js'
import { tuningSlots } from '../src/tuning.js'
import { VEHICLES } from '../src/vehicles.js'
import { COURSES } from '../src/course.js'
import { Race } from '../src/race.js'
import { driftDriver } from './drive-strategy.js'

const loss = { finish: 119.25, mode: 'duel', difficulty: 'easy', place: 2, course: 'akina', perfect: 0, hits: 4 }
const jade = 'paint:jade'
const ids = EQUIPMENT.map(item => item.id)

const milestones = {
  'paint:jade': 100, 'wheels:ice': 250, 'body:ducktail': 450, 'tip:titanium': 300,
  'tires:touring': 400, 'chassis:balanced': 550, 'gears:mountain': 800, 'exhaust:deep': 500,
  'engine:response': 360, 'chassis:lightweight': 340, 'exhaust:resonant': 260,
  'tip:quad': 320, 'engine:rev': 560, 'gears:overdrive': 360, 'chassis:stiff': 380,
  'body:wide': 260, 'tires:semislick': 300, 'chassis:quick': 260,
  'lights:neon': 240, 'engine:midrange': 310, 'chassis:settled': 240,
}
const legacy = [
  'paint:midnight', 'paint:ivory', 'paint:crimson', 'paint:livery',
  'wheels:graphite', 'wheels:silver', 'wheels:bronze', 'body:lip', 'body:wing', 'body:special',
  'tip:dual', 'engine:sport', 'gears:short', 'gears:long', 'tires:grip', 'tires:drift',
  'chassis:grip', 'chassis:drift', 'exhaust:street', 'exhaust:race',
]

const previousBasic = [
  'paint:sunset', 'paint:steel', 'wheels:white', 'wheels:champagne', 'body:skirt',
  'tip:carbon', 'gears:close', 'tires:progressive', 'exhaust:quiet',
  'paint:violet', 'paint:amber', 'wheels:crimson', 'wheels:mint', 'body:canards', 'body:diffuser',
  'tip:center', 'engine:torque', 'tires:endurance', 'tires:soft', 'exhaust:rasp', 'exhaust:smooth',
  'decal:stripe', 'decal:number', 'decal:checker', 'body:fog', 'tip:twincenter', 'engine:linear',
  'gears:sprint', 'tires:radial', 'chassis:compliant', 'exhaust:metallic', 'exhaust:dry',
]
const newBasic = [
  'lights:warm', 'lights:ice', 'lights:redtail', 'decal:bolt', 'decal:duotone', 'body:duct',
  'tip:stacked', 'gears:hill', 'tires:allround', 'exhaust:touring', 'exhaust:raw',
]
const newMilestones = ['lights:neon', 'engine:midrange', 'chassis:settled']

test('all non-stock equipment is unique and immutable, retaining original prices and migration IDs', () => {
  assert.ok(Object.isFrozen(EQUIPMENT) && Object.isFrozen(LEGACY_FREE_EQUIPMENT_IDS))
  assert.deepEqual([...LEGACY_FREE_EQUIPMENT_IDS].sort(), [...legacy].sort())
  assert.deepEqual([...ids].sort(), [...legacy, ...previousBasic, ...newBasic, ...Object.keys(milestones)].sort())
  assert.equal(new Set(ids).size, 84)
  assert.deepEqual([...NEW_EQUIPMENT_IDS].sort(), [...newBasic, ...newMilestones].sort())
  const categories = {
    appearance: ['paint', 'decal', 'lights', 'wheels', 'body'], drive: ['engine', 'gears'],
    handling: ['tires', 'chassis'], sound: ['tip', 'exhaust'],
  }
  for (const item of EQUIPMENT) {
    assert.ok(Object.isFrozen(item))
    assert.equal(item.id, item.slot + ':' + item.option)
    assert.ok(categories[item.category].includes(item.slot))
    assert.ok(item.name && item.description)
    assert.ok(Number.isSafeInteger(item.price) && item.price > 0)
    if (legacy.includes(item.id) || previousBasic.includes(item.id) || newBasic.includes(item.id)) {
      assert.equal(item.requirement, '')
      assert.equal(equipmentStatus(createProgress(), item), 'available')
      assert.equal(purchaseEquipment(null, item.id).status, 'insufficient')
    } else {
      assert.equal(item.price, milestones[item.id])
      assert.ok(item.requirement)
      assert.equal(equipmentStatus(createProgress(), item), 'locked')
    }
    if (['paint:livery', 'body:special'].includes(item.id)) {
      assert.deepEqual(item.compatible, ['ae86', 'fd3s'])
      assert.ok(Object.isFrozen(item.compatible))
    } else assert.equal(item.compatible, undefined)
  }
})

test('each workshop option except stock maps to exactly one compatible purchase', () => {
  for (const { id } of VEHICLES) {
    const parts = []
    for (const { id: slot, options } of tuningSlots(id)) {
      assert.equal(options[0].id, 'stock')
      assert.equal(options[0].equipment, undefined)
      for (const part of options.slice(1)) {
        assert.equal(part.equipment, slot + ':' + part.id)
        parts.push(part.equipment)
      }
    }
    const eligible = EQUIPMENT.filter(item => !item.compatible || item.compatible.includes(id))
    assert.deepEqual(parts.sort(), eligible.map(item => item.id).sort(), id)
  }
})

test('migrated legacy ownership is preserved without granting or consuming new milestones', () => {
  const p = createProgress({ owned: [...LEGACY_FREE_EQUIPMENT_IDS, 'engine:sport', 'not:a-part'] })
  assert.deepEqual([...p.owned].sort(), [...legacy].sort())
  for (const id of legacy) assert.equal(purchaseEquipment(p, id).status, 'owned')
  for (const id of Object.keys(milestones)) assert.equal(equipmentStatus(p, id), 'locked')
  assert.deepEqual(settleRace(p, loss).newUnlocks.map(part => part.id), [jade])
})

test('the first easy finish funds a choice of basic visual, handling, drivetrain and sound parts', () => {
  const { progress } = settleRace(null, loss)
  for (const id of ['paint:midnight', 'wheels:graphite', 'gears:short', 'tires:drift', 'tires:grip', 'exhaust:street', 'paint:sunset', 'paint:steel', 'wheels:white', 'exhaust:quiet',
    'paint:violet', 'paint:amber', 'wheels:crimson', 'wheels:mint', 'tip:center', 'tires:endurance', 'exhaust:smooth',
    'decal:stripe', 'decal:number', 'decal:checker', 'tip:twincenter', 'tires:radial', 'exhaust:dry',
    'lights:warm', 'lights:ice', 'lights:redtail', 'decal:bolt', 'decal:duotone', 'tires:allround', 'exhaust:touring']) {
    assert.equal(purchaseEquipment(progress, id).status, 'purchased', id)
  }
  const paint = purchaseEquipment(progress, 'paint:midnight')
  assert.equal(purchaseEquipment(paint.progress, 'wheels:graphite').status, 'purchased')
  assert.equal(purchaseEquipment(progress, 'engine:sport').status, 'insufficient')
  assert.equal(purchaseEquipment(progress, 'body:special').status, 'insufficient')
})

test('fresh, legacy and damaged saves produce bounded, JSON-safe, independent progress', () => {
  const empty = createProgress()
  assert.deepEqual(empty, { credits: 0, finishes: 0, wins: 0, clean: 0, group: 0, hard: 0, courses: [], owned: [] })
  for (const bad of [null, false, 10, '42', [], { version: 1, cars: {} }, Object.create({ credits: 500 })]) {
    assert.deepEqual(createProgress(bad), empty)
  }
  const raw = { finishes: 2, credits: Infinity, wins: 4, clean: -3, group: '2', hard: 0.5,
    courses: ['akina', 'akina', 'nope', 'akagi', 'myogi'], owned: [jade, false, jade, 'engine:invalid', '__proto__'] }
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
  assert.equal(equipmentStatus(first.progress, jade), 'available')
  const sale = purchaseEquipment(first.progress, jade)
  assert.equal(sale.status, 'purchased')
  assert.equal(sale.progress.credits, 20)
  assert.equal(first.progress.credits, first.reward)
  assert.equal(equipmentStatus(sale.progress, jade), 'owned')
  const repeat = purchaseEquipment(sale.progress, jade)
  assert.equal(repeat.status, 'owned')
  assert.deepEqual(repeat.progress, sale.progress)
  const next = settleRace(repeat.progress, loss)
  assert.deepEqual(next.newUnlocks.map(item => item.id), ['wheels:ice', 'lights:neon'])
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
  assert.deepEqual(unlocks.sort(), Object.keys(milestones).sort())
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
