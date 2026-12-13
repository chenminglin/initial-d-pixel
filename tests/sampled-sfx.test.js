import test from 'node:test'
import assert from 'node:assert/strict'
import { Sound } from '../src/audio.js'
import { SampleBank } from '../src/sfx.js'
import { samples } from '../src/sfx-clips.js'

test('all six licensed clips are small, distinct and decoded on audio setup', () => {
  const ids = ['count', 'go', 'tire', 'impact', 'turbo', 'pickup']
  assert.deepEqual(Object.keys(samples), ids)
  assert.equal(new Set(Object.values(samples)).size, 6)
  assert.ok(Object.values(samples).join('').length < 24_000)
  const context = audio()
  const bank = new SampleBank(context)
  assert.equal(bank.buffers.size, 6)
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
  r.nitro = 1
  sound.update(r, true)
  sound.update(r, true)
  r.impact = 0.64
  sound.update(r, true)
  sound.update(r, true)
  sound.muted = true
  assert.equal(sound.clip('count', 0.4), false)
  assert.deepEqual(calls.map(c => c[0]), ['count', 'go', 'pickup', 'tire', 'turbo', 'impact'])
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

function channel() { return { gain: { setTargetAtTime() {} } } }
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
