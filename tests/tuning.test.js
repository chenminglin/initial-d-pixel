import assert from 'node:assert/strict'
import test from 'node:test'
import { normalizeTune, tuneVehicle, tuningSlots } from '../src/tuning.js'
import { EQUIPMENT } from '../src/garage-economy.js'
import { Race } from '../src/race.js'
import { COURSES } from '../src/course.js'
import { VEHICLES, vehicleById } from '../src/vehicles.js'
import { driftDriver } from './drive-strategy.js'

const ae86 = vehicleById('ae86')
const stock = {
  paint: 'stock', wheels: 'stock', body: 'stock', tip: 'stock', decal: 'stock', lights: 'stock',
  engine: 'stock', gears: 'stock', tires: 'stock', chassis: 'stock', exhaust: 'stock',
}
const driftSetup = { gears: 'short', tires: 'drift', chassis: 'drift' }

test('metadata and option IDs are stable; incompatible parts are filtered per car', () => {
  for (const car of VEHICLES) {
    const slots = tuningSlots(car.id)
    assert.deepEqual(slots.map(s => s.id), Object.keys(stock))
    for (const slot of slots) {
      assert.ok(slot.label && ['appearance', 'performance'].includes(slot.group))
      assert.ok(Object.isFrozen(slot.options))
      assert.equal(slot.options[0].id, 'stock')
      assert.equal(new Set(slot.options.map(o => o.id)).size, slot.options.length)
      for (const option of slot.options) {
        assert.ok(option.label && option.description)
        assert.equal(option.equipment ?? null, option.id === 'stock' ? null : slot.id + ':' + option.id)
        if (option.equipment) assert.ok(EQUIPMENT.some(item => item.id === option.equipment))
        assert.equal(normalizeTune(car.id, { [slot.id]: option.id })[slot.id], option.id)
      }
    }
    const exclusive = ['ae86', 'fd3s'].includes(car.id)
    const { paint, body, wheels } = normalizeTune(car.id, { paint: 'livery', body: 'special', wheels: 'bronze' })
    assert.equal(paint, exclusive ? 'livery' : 'stock')
    assert.equal(body, exclusive ? 'special' : 'stock')
    assert.equal(wheels, 'bronze')
  }
})

test('corrupt saves cannot inject physics; unknown parts reset independently', () => {
  const inherited = Object.create({ engine: 'sport', exhaust: 'race' })
  for (const raw of [null, undefined, true, 4, 'sport', ['short'], inherited, Object.create(null)]) {
    assert.deepEqual(normalizeTune(ae86.id, raw), stock)
  }
  const raw = JSON.parse('{"__proto__":{"engine":"sport"},"speed":9,"engine":"toString","gears":["short"],"tires":17,"chassis":{},"paint":"ivory"}')
  const result = tuneVehicle(ae86, raw)
  assert.deepEqual(result.tune, { ...stock, paint: 'ivory' })
  assert.equal(result.performanceModified, false)
  assert.equal(result.physics, ae86.physics)
  result.tune.paint = 'crimson'
  assert.equal(raw.paint, 'ivory')
  assert.equal(normalizeTune(ae86.id).paint, 'stock')
})

test('stock identity and record class survive every cosmetic and sound-only part on all cars', () => {
  for (const car of VEHICLES) {
    assert.deepEqual(tuneVehicle(car).tune, stock)
    for (const exhaust of ['stock', 'street', 'race']) {
      const visual = { paint: 'crimson', body: 'wing', tip: 'dual', wheels: 'silver' }
      const setup = tuneVehicle(car, { ...visual, exhaust })
      assert.equal(setup.physics, car.physics)
      assert.equal(setup.performanceModified, false)
      assert.deepEqual(setup.visual, { ...visual, decal: 'stock', lights: 'stock' })
      assert.deepEqual(setup.sound, { engine: 'stock', exhaust, gears: 'stock' })
      assert.deepEqual(new Race(setup.physics).physics, car.physics)
    }
  }
})

test('all cars with the original 54 performance combinations stay inside Race bounds without clamping', () => {
  let count = 0
  for (const vehicle of VEHICLES) {
    for (const engine of ['stock', 'sport'])
      for (const gears of ['stock', 'short', 'long'])
        for (const tires of ['stock', 'drift', 'grip'])
          for (const chassis of ['stock', 'drift', 'grip']) {
            const raw = { engine, gears, tires, chassis }
            const setup = tuneVehicle(vehicle, raw)
            assert.equal(setup.performanceModified, Object.values(raw).some(v => v !== 'stock'))
            assert.equal(setup.sound.engine, engine)
            assert.equal(setup.sound.gears, gears)
            assert.ok(Object.values(setup.physics).every(v => v > 0.8 && v < 1.25))
            assert.deepEqual(new Race(setup.physics).physics, setup.physics)
            assert.deepEqual(tuneVehicle(vehicle, setup.tune).physics, setup.physics)
            count++
          }
  }
  assert.equal(count, VEHICLES.length * 54)
})

test('AE86 short gears launch harder; drift setup rewards short slides, not straight speed', () => {
  const simulate = raw => {
    const r = new Race(tuneVehicle(ae86, raw).physics)
    for (let i = 0; i < 100; i++) r.tick()
    const launch = r.player.speed
    r.press()
    r.slideTime = 0.30
    r.release()
    return { launch, charge: r.charge, bot: r.bot, ...r.physics }
  }
  const standard = simulate({})
  const drift = simulate(driftSetup)
  const grip = simulate({ gears: 'long', tires: 'grip', chassis: 'grip' })
  assert.ok(drift.launch > standard.launch && standard.launch > grip.launch)
  assert.ok(drift.speed < standard.speed && standard.speed < grip.speed)
  assert.ok(drift.grip < standard.grip && standard.grip < grip.grip)
  assert.ok(drift.drift > standard.drift && standard.drift > grip.drift)
  assert.ok(drift.charge > 0 && standard.charge === 0 && grip.charge === 0)
  assert.deepEqual(drift.bot, standard.bot)
  assert.deepEqual(grip.bot, standard.bot)
})

test('clean full-course drifting remains viable with short gearing on all cars and courses', () => {
  for (const course of COURSES) {
    for (const car of VEHICLES) {
      const setup = tuneVehicle(car, driftSetup)
      const race = new Race(setup.physics, undefined, course)
      const drive = driftDriver(0, 1, true)
      while (!race.finish && race.time < 140) {
        drive(race)
        race.tick()
      }
      const label = course.id + ' ' + car.id
      assert.ok(race.finish && race.report().win, label)
      assert.equal(race.hits, 0, label)
      assert.equal(race.perfect, course.bends.length, label)
    }
  }
})

test('the mountain shop equipment makes a distinct setup without exceeding race physics limits', () => {
  for (const car of VEHICLES) {
    const gear = tuneVehicle(car, { gears: 'mountain' })
    const tire = tuneVehicle(car, { tires: 'touring' })
    const suspension = tuneVehicle(car, { chassis: 'balanced' })
    assert.ok(gear.physics.acceleration > car.physics.acceleration && gear.physics.speed < car.physics.speed)
    assert.ok(tire.physics.grip > car.physics.grip && tire.physics.acceleration < car.physics.acceleration)
    assert.ok(suspension.physics.drift > car.physics.drift && suspension.physics.speed < car.physics.speed)
    const full = tuneVehicle(car, { engine: 'sport', tires: 'touring', chassis: 'balanced', gears: 'mountain', exhaust: 'deep', body: 'ducktail', wheels: 'ice', paint: 'jade', tip: 'titanium' })
    assert.deepEqual(new Race(full.physics).physics, full.physics)
    assert.deepEqual(full.visual, { decal: 'stock', lights: 'stock', body: 'ducktail', wheels: 'ice', paint: 'jade', tip: 'titanium' })
    assert.equal(full.sound.exhaust, 'deep')
    assert.equal(tuneVehicle(car, { exhaust: 'deep' }).performanceModified, false)
  }
})


test('new parts use real visual and racing options, and all legal combinations fit Race bounds', () => {
  for (const car of VEHICLES) {
    const slots = tuningSlots(car.id)
    const ids = slot => slots.find(({ id }) => id === slot).options.map(option => option.id)
    for (const engine of ids('engine')) for (const gears of ids('gears'))
      for (const tires of ids('tires')) for (const chassis of ids('chassis')) {
        const setup = tuneVehicle(car, { engine, gears, tires, chassis })
        assert.deepEqual(new Race(setup.physics).physics, setup.physics, [car.id, engine, gears, tires, chassis].join('/'))
      }
    const setup = tuneVehicle(car, { paint: 'sunset', wheels: 'white', body: 'skirt', tip: 'carbon', exhaust: 'resonant' })
    assert.equal(setup.performanceModified, false)
    assert.equal(setup.physics, car.physics)
    assert.deepEqual(setup.visual, { decal: 'stock', lights: 'stock', paint: 'sunset', wheels: 'white', body: 'skirt', tip: 'carbon' })
    assert.equal(setup.sound.exhaust, 'resonant')
    const performance = tuneVehicle(car, { engine: 'response', gears: 'close', tires: 'progressive', chassis: 'lightweight' })
    assert.equal(performance.performanceModified, true)
    assert.ok(performance.physics.acceleration > car.physics.acceleration)
    assert.ok(performance.physics.drift > car.physics.drift)
    assert.deepEqual(performance.sound, { engine: 'response', gears: 'close', exhaust: 'stock' })
  }
})

test('new engine, transmission and handling parts trade pace against control as advertised', () => {
  const specs = [
    ['engine', 'midrange', { acceleration: 2.8, speed: 0.6, drift: -1.2 }],
    ['gears', 'hill', { acceleration: 3.2, speed: 0.3, grip: -0.8 }],
    ['tires', 'allround', { grip: 1.2, drift: 2, speed: -0.7 }],
    ['chassis', 'settled', { grip: 1.6, speed: 0.4, drift: -2.4 }],
    ['engine', 'linear', { acceleration: 2, drift: 0.8, speed: -0.4 }],
    ['gears', 'sprint', { acceleration: 6, drift: 0.4, speed: -1.6 }],
    ['tires', 'radial', { acceleration: -0.5, grip: 1.4, drift: 0.8 }],
    ['tires', 'semislick', { grip: 3.1, drift: -1, acceleration: -2.5 }],
    ['chassis', 'compliant', { drift: 3, grip: 0.5, speed: -1.4 }],
    ['chassis', 'quick', { drift: 2.8, grip: -0.7, speed: -0.5 }],
    ['engine', 'torque', { speed: -1.5, acceleration: 3.7, drift: 1 }],
    ['engine', 'rev', { speed: 3, acceleration: -3 }],
    ['gears', 'overdrive', { speed: 2, acceleration: -9 }],
    ['tires', 'endurance', { speed: .8, grip: 1, drift: -2 }],
    ['tires', 'soft', { speed: -1, grip: 3.2, drift: -2 }],
    ['chassis', 'stiff', { speed: -.6, grip: 1.7, drift: -1 }],
  ]
  for (const car of VEHICLES) {
    for (const [slot, option, changes] of specs) {
      const setup = tuneVehicle(car, { [slot]: option })
      assert.equal(setup.performanceModified, true)
      for (const [stat, value] of Object.entries(car.physics)) {
        assert.equal(setup.physics[stat], value * (1 + (changes[stat] ?? 0) / 100))
      }
    }
  }
})

test('new cosmetic and exhaust sets preserve stock performance, distinct tones and shift points', async () => {
  const { engineVoice } = await import('../src/audio.js')
  const { EngineAudioDrive } = await import('../src/engine-audio-drive.js')
  for (const car of VEHICLES) {
    const original = engineVoice(car.id)
    for (const [exhaust, visual] of [
      ['rasp', { paint: 'violet', wheels: 'crimson', body: 'canards', tip: 'center' }],
      ['smooth', { paint: 'amber', wheels: 'mint', body: 'diffuser', tip: 'quad' }],
    ]) {
      const setup = tuneVehicle(car, { ...visual, exhaust })
      assert.deepEqual(setup.visual, { ...visual, decal: 'stock', lights: 'stock' })
      assert.equal(setup.performanceModified, false)
      assert.equal(setup.physics, car.physics)
      const voice = engineVoice(car.id, setup.sound)
      assert.equal(voice.pull, original.pull)
      assert.ok(exhaust === 'rasp' ? voice.cutoff > original.cutoff : voice.cutoff < original.cutoff)
    }
    assert.ok(engineVoice(car.id, { engine: 'torque' }).pull < original.pull)
    assert.ok(engineVoice(car.id, { engine: 'rev' }).pull > original.pull)
    const highway = new EngineAudioDrive(car.id, 'overdrive')
    const standard = new EngineAudioDrive(car.id)
    assert.equal(highway.limits[0], standard.limits[0])
    assert.ok(highway.limits.at(-1) > standard.limits.at(-1))
  }
})

test('decals stack independently of paint, body and exhaust; the new voices do not change physics', async () => {
  const { engineVoice } = await import('../src/audio.js')
  const { EngineAudioDrive } = await import('../src/engine-audio-drive.js')
  for (const car of VEHICLES) {
    const stockVoice = engineVoice(car.id)
    for (const decal of ['stripe', 'number', 'checker']) {
      for (const [body, exhaust] of [['fog', 'metallic'], ['wide', 'dry']]) {
        const visual = { paint: 'ivory', wheels: 'stock', body, tip: 'twincenter', decal }
        const setup = tuneVehicle(car, { ...visual, exhaust })
        assert.deepEqual(setup.visual, { ...visual, lights: 'stock' })
        assert.equal(setup.physics, car.physics)
        assert.equal(setup.performanceModified, false)
        const voice = engineVoice(car.id, setup.sound)
        assert.equal(voice.pull, stockVoice.pull)
        assert.ok(exhaust === 'metallic' ? voice.decay > stockVoice.decay : voice.decay < stockVoice.decay)
      }
    }
    const linear = engineVoice(car.id, { engine: 'linear' })
    assert.ok(linear.pull > stockVoice.pull && linear.bite < stockVoice.bite)
    const sprint = new EngineAudioDrive(car.id, 'sprint')
    const standard = new EngineAudioDrive(car.id)
    assert.ok(sprint.limits[2] < standard.limits[2])
    assert.equal(sprint.limits.at(-1), standard.limits.at(-1))
  }
  const livery = tuneVehicle(ae86, { paint: 'livery', decal: 'stripe' })
  assert.equal(livery.visual.paint, 'livery')
  assert.equal(livery.visual.decal, 'stripe')
  assert.equal(normalizeTune(ae86.id, { ...livery.tune, decal: 'stale' }).decal, 'stock')
})

test('lamp kits stack with decals, vented hoods and tips without changing physics or engine voice', async () => {
  const { engineVoice } = await import('../src/audio.js')
  const { EngineAudioDrive } = await import('../src/engine-audio-drive.js')
  for (const car of VEHICLES) {
    const original = engineVoice(car.id)
    for (const lights of ['warm', 'ice', 'neon', 'redtail']) {
      for (const decal of ['bolt', 'duotone']) {
        const visual = { paint: 'violet', wheels: 'mint', body: 'duct', tip: 'stacked', decal, lights }
        const setup = tuneVehicle(car, visual)
        assert.deepEqual(setup.visual, visual)
        assert.equal(setup.physics, car.physics)
        assert.equal(setup.performanceModified, false)
        assert.deepEqual(engineVoice(car.id, setup.sound), original)
      }
    }
    for (const exhaust of ['touring', 'raw']) {
      const setup = tuneVehicle(car, { exhaust })
      assert.equal(setup.physics, car.physics)
      assert.equal(setup.performanceModified, false)
      const voice = engineVoice(car.id, setup.sound)
      assert.equal(voice.pull, original.pull)
      assert.ok(exhaust === 'raw' ? voice.cutoff > original.cutoff : voice.cutoff < original.cutoff)
    }
    const mid = tuneVehicle(car, { engine: 'midrange', gears: 'hill' })
    assert.ok(engineVoice(car.id, mid.sound).pull > original.pull)
    const hill = new EngineAudioDrive(car.id, mid.sound.gears)
    const standard = new EngineAudioDrive(car.id)
    assert.equal(hill.limits[0], standard.limits[0])
    assert.ok(hill.limits[3] - hill.limits[2] < standard.limits[3] - standard.limits[2])
    assert.equal(hill.limits.at(-1), standard.limits.at(-1))
  }
})
