import test from 'node:test'
import assert from 'node:assert/strict'
import { Sound } from '../src/audio.js'
import { SampleBank } from '../src/sfx.js'
import { samples } from '../src/sfx-clips.js'

test('all five licensed clips are small, distinct and decoded on audio setup', () => {
  const ids = ['count', 'go', 'tire', 'impact', 'pickup']
  assert.deepEqual(Object.keys(samples), ids)
  assert.equal(new Set(Object.values(samples)).size, 5)
  assert.ok(Object.values(samples).join('').length < 24_000)
  const context = audio()
  const bank = new SampleBank(context)
  assert.equal(bank.buffers.size, 5)
  assert.equal(bank.play('tire', 0.21, 0.95), true)
  assert.equal(context.nodes[0].playbackRate.value, 0.95)
  bank.stop()
  assert.equal(context.nodes[0].stopped, 1)
  assert.equal(bank.active.size, 0)
  context.state = 'suspended'
  assert.equal(bank.play('tire', 0.21), false)
})

test('countdown, boosts, slides and hits play once at their existing triggers', () => {
  const sound = new Sound(), calls = []
  Object.assign(sound, {
    live: true,
    ctx: { currentTime: 0.1 },
    next: 8,
    motorAt() { return 0.05 },
    motor: channel(), air: channel(), skid: channel(),
    samples: { play(...args) { calls.push(args); return true } },
  })
  sound.countdown(false)
  sound.countdown(true)
  sound.pickup('charge')
  const r = { player: { speed: 35 }, boost: 0, nitro: 0, drifting: false, impact: 0 }
  sound.update(r, true)
  r.drifting = true
  sound.update(r, true)
  sound.update(r, true)
  r.boost = 1
  sound.update(r, true)
  sound.update(r, true)
  r.nitro = 1
  sound.update(r, true)
  sound.update(r, true)
  r.nitro = 0
  sound.update(r, true)
  r.boost = 0
  r.impact = 0.64
  sound.update(r, true)
  sound.update(r, true)
  sound.muted = true
  assert.equal(sound.clip('count', 0.4), false)
  assert.deepEqual(calls.map(c => c[0]), ['count', 'go', 'pickup', 'tire', 'impact'])
})

test('countdown and pickups keep synthesized fallback when samples are unavailable', () => {
  const sound = new Sound(), tones = []
  sound.tone = (...args) => tones.push(args[0])
  sound.countdown(false)
  sound.countdown(true)
  sound.pickup('jump')
  sound.pickup('charge')
  assert.deepEqual(tones, [523, 1046, 340, 660])
})

test('drift mini-boost and nitro use one engine cue with different strength and no extra wind', () => {
  const sound = new Sound(), punches = [], calls = []
  Object.assign(sound, {
    live: true,
    ctx: { currentTime: 2 },
    next: 9,
    motorAt(state, now, punch) { punches.push(punch); return 0.044 + punch * 0.022 },
    motor: channel(), air: channel(), skid: channel(),
    samples: { play(id) { calls.push(id); return true } },
  })
  const r = { player: { speed: 35 }, boost: 0, nitro: 0, drifting: false, impact: 0 }
  sound.update(r, true)
  const wind = sound.air.gain.value
  const motor = sound.motor.gain.value
  r.boost = 1
  sound.update(r, true)
  assert.ok(punches.at(-1) > 0.58 && punches.at(-1) < 0.60)
  assert.equal(sound.air.gain.value, wind)
  sound.ctx.currentTime += 0.20
  sound.update(r, true)
  assert.equal(punches.at(-1), 0)
  // Full nitro still triggers while a mini-boost is active, with no double cue.
  r.nitro = 1
  sound.update(r, true)
  assert.ok(punches.at(-1) > 0.99)
  assert.ok(sound.motor.gain.value > motor * 1.45)
  assert.equal(sound.air.gain.value, wind)
  assert.deepEqual(calls, [])
  sound.ctx.currentTime += 0.16
  sound.update(r, true)
  assert.ok(punches.at(-1) < 0.25 && punches.at(-1) > 0)
  sound.ctx.currentTime += 0.16
  sound.update(r, true)
  assert.equal(punches.at(-1), 0)
  assert.equal(sound.air.gain.value, wind)
  r.nitro = 0
  sound.update(r, true)
  assert.equal(punches.at(-1), 0, 'do not replay a previously triggered mini-boost')
  assert.deepEqual(calls, [])
})

function channel() { return { gain: { setTargetAtTime(value) { this.value = value } } } }
function audio() {
  return {
    state: 'running',
    nodes: [],
    decodeAudioData(bytes, success) {
      assert.equal(Buffer.from(bytes).toString('ascii', 0, 3), 'ID3')
      success({ duration: 0.3 })
      return Promise.resolve()
    },
    createBufferSource() {
      const node = { playbackRate: {}, connect() {}, disconnect() {}, start() {},
        stopped: 0, stop() { this.stopped++; this.onended() } }
      this.nodes.push(node)
      return node
    },
    createGain() { return { gain: {}, connect() {}, disconnect() {} } },
  }
}
