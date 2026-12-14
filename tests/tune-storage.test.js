import test from 'node:test'
import assert from 'node:assert/strict'
import { TuneStore } from '../src/tune-storage.js'
import { engineVoice } from '../src/audio.js'

test('v1 saves migrate only valid installed gear while preserving purchases and credits', async () => {
  let value = JSON.stringify({
    version: 1, cars: { ae86: { paint: 'bad', gears: 'short', tires: 'touring' },
      fd3s: { exhaust: 'race' }, r32: { paint: 'livery' }, XXX: {} },
    progress: { finishes: 4, credits: 180, owned: ['paint:jade'] },
  })
  const platform = { version: 9500, sdk: {
    getStorage: async () => ({ data: value }),
    setStorage: async ({ data }) => {
      value = data
      return { errMsg: 'setStorage:ok' }
    },
  } }
  const store = new TuneStore()
  await store.load(platform)
  assert.equal(store.get('ae86').paint, 'stock')
  assert.equal(store.get('ae86').gears, 'short')
  assert.equal(store.get('ae86').tires, 'stock', 'previously paid gear is not grandfathered')
  assert.equal(store.get('r32').paint, 'stock', 'incompatible parts are not grandfathered')
  assert.equal(store.progress.credits, 180)
  assert.equal(store.progress.finishes, 4)
  assert.deepEqual([...store.progress.owned].sort(), ['exhaust:race', 'gears:short', 'paint:jade'])
  assert.equal(store.buy('gears:short').status, 'owned')
  assert.equal(store.progress.credits, 180)
  assert.equal(store.buy('paint:crimson').status, 'purchased')
  assert.equal(await store.save('unknown', {}), false)
  await Promise.all([store.save('fd3s', { exhaust: 'race' }), store.save('ae86', { paint: 'crimson' })])
  const second = new TuneStore()
  await second.load(platform)
  assert.equal(second.get('fd3s').exhaust, 'race')
  assert.equal(second.get('fd3s').paint, 'stock')
  assert.equal(second.get('ae86').paint, 'crimson')
  assert.equal(second.get('ae86').exhaust, 'stock')
  assert.equal(JSON.parse(value).version, 2)
  assert.deepEqual(Object.keys(JSON.parse(value).cars).sort(), ['ae86', 'fd3s', 'r32'])
})

test('engine and exhaust alter timbre and response, while exterior IDs do not', () => {
  const stock = engineVoice('ae86')
  assert.deepEqual(engineVoice('ae86', { tip: 'dual', paint: 'crimson' }), stock)
  assert.notDeepEqual(engineVoice('fd3s'), stock)
  assert.ok(engineVoice('ae86', { exhaust: 'street' }).cutoff < stock.cutoff)
  assert.ok(engineVoice('ae86', { exhaust: 'race' }).cutoff > stock.cutoff)
  assert.ok(engineVoice('ae86', { engine: 'sport' }).pull > stock.pull)
})

test('new equipment is gated by ownership, purchasable after a race, and saved with the original tunes', async () => {
  let data = JSON.stringify({ version: 1, cars: { ae86: { paint: 'crimson' }, fd3s: { gears: 'short' } } })
  const platform = { version: 9500, sdk: {
    getStorage: async () => ({ data }),
    setStorage: async (change) => { data = change.data; return { errMsg: 'setStorage:ok' } },
  } }
  const store = new TuneStore()
  await store.load(platform)
  assert.equal(store.get('ae86').paint, 'crimson')
  assert.equal(store.buy('paint:jade').status, 'locked')
  await store.save('ae86', { paint: 'jade', wheels: 'silver' })
  assert.equal(store.get('ae86').paint, 'stock')
  assert.equal(store.get('ae86').wheels, 'stock')
  const race = store.settle({ finish: 110, place: 2, course: 'akina', mode: 'duel', difficulty: 'easy', perfect: 0, hits: 4 })
  assert.ok(race.reward >= 100)
  assert.equal(store.buy('paint:jade').status, 'purchased')
  const balance = store.progress.credits
  assert.equal(store.buy('paint:jade').status, 'owned')
  assert.equal(store.progress.credits, balance)
  await Promise.all([store.save('ae86', { paint: 'jade' }), store.save('r32', { paint: 'jade' })])
  const reloaded = new TuneStore()
  await reloaded.load(platform)
  assert.equal(reloaded.progress.credits, balance)
  assert.ok(reloaded.progress.owned.includes('paint:jade'))
  assert.equal(reloaded.get('ae86').paint, 'jade')
  assert.equal(reloaded.get('r32').paint, 'jade')
  assert.equal(reloaded.get('fd3s').gears, 'short')
})


test('fresh stores only fit stock parts, and reloading v2 does not grant unbought parts', async () => {
  const initial = JSON.stringify({ version: 2, cars: { fc3s: { engine: 'sport', tip: 'dual' } } })
  let data = initial
  const platform = { version: 9500, sdk: {
    getStorage: async () => ({ data }),
    setStorage: async (change) => { data = change.data; return { errMsg: 'setStorage:ok' } },
  } }
  const store = new TuneStore()
  await store.load(platform)
  assert.equal(store.get('fc3s').engine, 'stock')
  assert.equal(store.get('fc3s').tip, 'stock')
  assert.deepEqual(store.progress.owned, [])
  assert.equal(store.buy('wheels:graphite').status, 'insufficient')
  await store.save('ae86', { gears: 'short', paint: 'midnight' })
  assert.ok(Object.values(store.get('ae86')).every(value => value === 'stock'))
  store.settle({ finish: 110, place: 2, course: 'akina', mode: 'duel', difficulty: 'easy', perfect: 0, hits: 4 })
  assert.equal(store.buy('gears:short').status, 'purchased')
  await store.save('ae86', { gears: 'short', paint: 'midnight' })
  assert.equal(store.get('ae86').gears, 'short')
  assert.equal(store.get('ae86').paint, 'stock')
  const reloaded = new TuneStore()
  await reloaded.load(platform)
  assert.deepEqual(reloaded.progress.owned, ['gears:short'])
  assert.equal(reloaded.get('ae86').gears, 'short')
  assert.equal(reloaded.get('fc3s').engine, 'stock')
})
