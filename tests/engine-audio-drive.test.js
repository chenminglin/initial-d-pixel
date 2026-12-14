import assert from 'node:assert/strict'
import test from 'node:test'
import { EngineAudioDrive } from '../src/engine-audio-drive.js'
import { engineVoice } from '../src/audio.js'

test('rising road speed produces audible RPM drops and brief ignition cuts across frame rates', () => {
  for (const fps of [30, 60, 120]) {
    const drive = new EngineAudioDrive()
    let prev = drive.update({ speed: 0, time: 0 })
    const times = []
    for (let frame = 1; frame <= 3 * fps; frame++) {
      const time = frame / fps
      const state = drive.update({ speed: time * 25, time })
      if (state.gear !== prev.gear) {
        assert.equal(state.gear, prev.gear + 1)
        assert.ok(prev.rpm - state.rpm > 300)
        assert.equal(state.shift, 1)
        times.push(time)
      } else assert.ok(state.shift <= prev.shift)
      if (times.length && time - times.at(-1) > 0.13) assert.equal(state.shift, 0)
      prev = state
    }
    assert.equal(times.length, 5)
  }
})

test('hovering around the upshift threshold does not chatter, and braking can skip gears', () => {
  const drive = new EngineAudioDrive()
  assert.equal(drive.update({ speed: 13, time: 0 }).gear, 1)
  assert.equal(drive.update({ speed: 14.1, time: 0.05 }).gear, 2)
  for (let i = 1; i <= 30; i++) {
    const state = drive.update({ speed: i % 2 ? 13 : 15, time: 0.05 + i / 30 })
    assert.equal(state.gear, 2)
    if (i > 4) assert.equal(state.shift, 0)
  }
  assert.equal(drive.update({ speed: 10, time: 1.1 }).gear, 1)
  assert.equal(drive.update({ speed: 65, time: 1.2 }).gear, 6)
  const brake = drive.update({ speed: 17, time: 1.25 })
  assert.equal(brake.gear, 2)
  assert.equal(brake.shift, 0)
})

test('short gearing revs higher within a gear and shifts earlier; voices have distinct RPM ranges', () => {
  const sample = (gears, speed, id = 'ae86') => new EngineAudioDrive(id, gears).update({ speed, time: 1 })
  assert.ok(sample('short', 10).rpm > sample('stock', 10).rpm)
  assert.ok(sample('stock', 10).rpm > sample('long', 10).rpm)
  assert.equal(sample('short', 13).gear, 2)
  assert.equal(sample('stock', 13).gear, 1)
  assert.equal(sample('long', 15).gear, 1)
  const rpms = ['ae86', 'fc3s', 'fd3s', 'gc8'].map(id => sample('stock', 33, id).rpm)
  assert.equal(new Set(rpms).size, rpms.length)
  assert.equal(sample('short', 50).shift, 0, 'no false shift on initial update at speed')
})

test('engine load responds to acceleration, drift and nitro; idle stays quiet', () => {
  const sample = (start, flags = {}) => {
    const drive = new EngineAudioDrive()
    drive.update({ speed: start, time: 0 })
    return drive.update({ speed: 30, time: 0.1, ...flags })
  }
  const cruise = sample(30)
  assert.ok(sample(29).load > cruise.load && sample(31).load < cruise.load)
  for (const key of ['drifting', 'nitro']) {
    const raised = sample(30, { [key]: true })
    assert.ok(raised.rpm > cruise.rpm && raised.load > cruise.load)
  }
  const idle = new EngineAudioDrive().update({ speed: 0, time: 0, drifting: true, nitro: true })
  assert.equal(idle.rpm, 850)
  assert.ok(idle.load < 0.1)
})

test('pause, restart, large time gaps and malformed samples never destabilize the drive', () => {
  const drive = new EngineAudioDrive()
  const first = drive.update({ speed: 0, time: 0 })
  const up = drive.update({ speed: 15, time: 0.1 })
  assert.deepEqual(drive.update({ speed: 0, time: 0.1 }), up)
  assert.equal(drive.update({ speed: 15, time: 2 }).shift, 0)
  assert.deepEqual(drive.update({ speed: 0, time: 0 }), first)
  const gap = drive.update({ speed: 10, time: 120 })
  assert.ok(gap.rpm > first.rpm && gap.rpm < new EngineAudioDrive().update({ speed: 10, time: 0 }).rpm)
  for (const speed of [200, 1000, -5, NaN, Infinity, undefined]) {
    const state = new EngineAudioDrive('unknown', 'unknown').update({ speed, time: NaN, drifting: true, nitro: true })
    assert.ok(state.rpm >= 800 && state.rpm <= 8000)
    assert.ok(state.gear >= 1 && state.gear <= 6)
    assert.ok(state.load >= 0 && state.load <= 1)
    assert.ok(state.shift >= 0 && state.shift <= 1)
  }
})


test('new parts change the configured engine tone and high-gear shift thresholds', () => {
  const stock = engineVoice('ae86')
  const quiet = engineVoice('ae86', { exhaust: 'quiet' })
  const resonant = engineVoice('ae86', { exhaust: 'resonant' })
  const response = engineVoice('ae86', { engine: 'response' })
  assert.ok(quiet.bite < stock.bite && quiet.cutoff < stock.cutoff)
  assert.ok(resonant.base < stock.base && resonant.bite > stock.bite && resonant.overtone !== stock.overtone)
  assert.ok(response.cutoff > stock.cutoff && response.bite > stock.bite)
  const base = new EngineAudioDrive('ae86'), close = new EngineAudioDrive('ae86', 'close')
  assert.equal(close.limits[0], base.limits[0])
  assert.ok(close.limits[4] < base.limits[4])
  assert.ok(close.limits.every((v, i) => !i || v > close.limits[i - 1]))
})
