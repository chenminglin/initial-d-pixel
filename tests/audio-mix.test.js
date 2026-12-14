import assert from 'node:assert/strict'
import test from 'node:test'
import { Sound } from '../src/audio.js'
import { audioGain, audioLevels, DEFAULT_AUDIO_LEVELS } from '../src/audio-levels.js'
import { TuneStore } from '../src/tune-storage.js'

function channel() {
  return {
    gain: {
      cancelScheduledValues() {},
      exponentialRampToValueAtTime() {},
      setValueAtTime() {},
      setTargetAtTime(value) { this.value = value },
    },
    connect(destination) { this.destination = destination },
    disconnect() {},
  }
}

test('music and race effects are routed to independently controlled gain nodes', () => {
  const sound = new Sound()
  const created = []
  sound.live = true
  sound.ctx = {
    currentTime: 2,
    destination: {},
    createGain() {
      const result = channel()
      created.push(result)
      return result
    },
    createOscillator: () => ({ frequency: {}, connect() {}, start() {}, stop() {} }),
  }
  sound.musicBus = channel()
  sound.effectsBus = channel()
  sound.setLevels({ music: 0, effects: 0.75 })
  assert.equal(sound.musicBus.gain.value, 0)
  assert.equal(sound.effectsBus.gain.value, audioGain(0.75))
  sound.tone(200)
  sound.tone(800, 0.1, 0.03, 'triangle', 0, 0, 'music')
  assert.equal(created[0].destination, sound.effectsBus)
  assert.equal(created[1].destination, sound.musicBus)
  sound.setLevels({ music: 0.5, effects: 0 })
  assert.equal(sound.musicBus.gain.value, audioGain(0.5))
  assert.equal(sound.effectsBus.gain.value, 0)
})

test('old workshop saves default the volume; new saves preserve both channels and car setups', async () => {
  let payload = JSON.stringify({ version: 1, cars: { ae86: { gears: 'short' }, fd3s: { exhaust: 'race' } } })
  const platform = { version: 9500, sdk: {
    getStorage: async () => ({ data: payload }),
    setStorage: async ({ data }) => {
      payload = data
      return { errMsg: 'setStorage:ok' }
    },
  } }
  const store = new TuneStore()
  await store.load(platform)
  assert.deepEqual(store.audio, DEFAULT_AUDIO_LEVELS)
  store.setAudio({ music: -0.1, effects: 0.61 })
  await store.persist()
  await store.save('fd3s', { exhaust: 'race' })
  const fresh = new TuneStore()
  await fresh.load(platform)
  assert.deepEqual(fresh.audio, { music: 0, effects: 0.61 })
  assert.equal(fresh.get('ae86').gears, 'short')
  assert.equal(fresh.get('fd3s').exhaust, 'race')
  assert.deepEqual(audioLevels({ music: 'silent', effects: 5 }), { music: DEFAULT_AUDIO_LEVELS.music, effects: 1 })
})
