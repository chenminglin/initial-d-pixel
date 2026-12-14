import { SampleBank } from './sfx.js'
import { audioGain, audioLevels } from './audio-levels.js'
import { EngineAudioDrive } from './engine-audio-drive.js'

// Gesture-unlocked Web Audio; retain the original music and reactive engine.
const stockVoice = { base: 40, pull: 1.85, ripple: 2, wobble: 2, cutoff: 380, bite: 0.075, overtone: 2, wave: 'sawtooth' }
const engines = {
  ae86: stockVoice,
  fd3s: { ...stockVoice, base: 53, pull: 1.98, ripple: 1.15, wobble: 0.8, cutoff: 510, bite: 0.24, overtone: 2.5, wave: 'triangle' },
  fc3s: { ...stockVoice, base: 50, pull: 1.9, ripple: 1.25, wobble: 1, cutoff: 470, bite: 0.18, overtone: 2.5, wave: 'triangle' },
  gc8: { ...stockVoice, base: 34, pull: 1.58, wobble: 3.6, cutoff: 325, bite: 0.2, overtone: 1.5 },
  levin: { ...stockVoice, base: 43, pull: 1.97, wobble: 2.3, cutoff: 465, bite: 0.135 },
  ek9: { ...stockVoice, base: 48, pull: 2.08, ripple: 1.5, wobble: 1.1, cutoff: 540, bite: 0.17, overtone: 3 },
  evo4: { ...stockVoice, base: 36, pull: 1.69, ripple: 2.6, wobble: 3, cutoff: 370, bite: 0.19, overtone: 1.5 },
  sxe10: { ...stockVoice, base: 42, pull: 1.8, ripple: 1.3, wobble: 1.4, cutoff: 425, bite: 0.125, wave: 'triangle' },
}
const engineMods = new Map([
  ['sport', { pull: 1.1, cutoff: 1.07 }],
  ['response', { base: 3, pull: 1.04, cutoff: 1.23, bite: 0.045 }],
  ['torque', { base: -3, pull: 0.94, cutoff: 0.88, bite: 0.07 }],
  ['linear', { base: 1, pull: 1.02, cutoff: 0.96, bite: -0.025 }],
  ['midrange', { base: -1, pull: 1.075, cutoff: 1.09, bite: 0.05 }],
  ['rev', { base: 2, pull: 1.17, cutoff: 1.16, bite: 0.025 }],
])
const exhausts = {
  touring: { base: -6, cutoff: 0.73, bite: 0.03, overtone: 1.25, decay: 0.075 },
  raw: { base: -3, cutoff: 1.48, bite: 0.21, overtone: 2.5, decay: 0.027 },
  metallic: { base: -1, cutoff: 1.29, bite: 0.15, overtone: 2.75, decay: 0.095 },
  dry: { base: 2, cutoff: 1.06, bite: 0.08, overtone: 2, decay: 0.018 },
  rasp: { base: 1, cutoff: 1.38, bite: 0.16, overtone: 3 },
  smooth: { base: -5, cutoff: 0.69, bite: 0.045, overtone: 1.5 },
  stock: { base: 0, cutoff: 1, bite: 0 },
  street: { base: -5, cutoff: 0.76, bite: 0.15 },
  race: { base: -2, cutoff: 1.65, bite: 0.23 },
  deep: { base: -7, cutoff: 0.60, bite: 0.20 },
  quiet: { base: 0, cutoff: 0.64, bite: -0.10 },
  resonant: { base: -4, cutoff: 1.14, bite: 0.24, overtone: 1.5 },
}
export function engineVoice(vehicleId, parts = {}) {
  const engine = engines[vehicleId] || stockVoice
  const exhaust = exhausts[parts.exhaust] || exhausts.stock
  const mod = engineMods.get(parts.engine) ?? {}
  return {
    ...engine, base: engine.base + exhaust.base + (mod.base ?? 0),
    pull: engine.pull * (mod.pull ?? 1),
    cutoff: engine.cutoff * exhaust.cutoff * (mod.cutoff ?? 1),
    bite: Math.max(0.018, Math.min(0.48, engine.bite + exhaust.bite + (mod.bite ?? 0))),
    overtone: exhaust.overtone || engine.overtone,
    decay: exhaust.decay ?? 0.05,
  }
}

export class Sound {
  constructor() {
    this.muted = false
    this.live = false
    this.step = 0
    this.voice = stockVoice
    this.driveAudio = new EngineAudioDrive()
    this.levels = audioLevels()
  }
  start() {
    clearTimeout(this.ending)
    this.live = true
    if (this.muted) return
    try {
      const Audio = window.AudioContext || window.webkitAudioContext
      if (!Audio) return
      if (!this.ctx) {
        const c = (this.ctx = new Audio())
        const channel = (g, dest = c.destination) => {
          const gain = c.createGain()
          gain.gain.value = g
          gain.connect(dest)
          return gain
        }
        this.effectsBus = channel(audioGain(this.levels.effects))
        this.musicBus = channel(audioGain(this.levels.music))
        this.samples = new SampleBank(c, this.effectsBus)
        this.motor = channel(0.025, this.effectsBus)
        this.engine = c.createOscillator()
        this.engine.type = 'sawtooth'
        this.engine.frequency.value = 42
        const filter = c.createBiquadFilter()
        this.engineFilter = filter
        filter.frequency.value = 380
        this.engine.connect(filter)
        this.harmonic = c.createOscillator()
        this.harmonic.type = 'triangle'
        this.harmonic.frequency.value = 84
        this.harmonicGain = c.createGain()
        this.harmonicGain.gain.value = 0
        this.harmonic.connect(this.harmonicGain)
        this.harmonicGain.connect(filter)
        filter.connect(this.motor)
        this.engine.start()
        this.harmonic.start()
        this.air = channel(0, this.effectsBus)
        this.skid = channel(0, this.effectsBus)
        const buffer = c.createBuffer(1, c.sampleRate, c.sampleRate)
        const wave = buffer.getChannelData(0)
        for (let i = 0; i < wave.length; i++) wave[i] = Math.random() * 2 - 1
        const noise = c.createBufferSource()
        noise.buffer = buffer
        noise.loop = true
        const tire = c.createBiquadFilter()
        tire.type = 'bandpass'
        tire.frequency.value = 1670
        tire.Q.value = 4
        noise.connect(this.air)
        noise.connect(tire)
        tire.connect(this.skid)
        noise.start()
      }
      this.applyVoice()
      this.ctx.resume().catch(() => {})
      this.next = this.ctx.currentTime
    } catch (e) {
      this.stop()
    }
  }
  stop() {
    this.live = false
    if (this.samples) this.samples.stop()
    if (this.ctx) this.ctx.suspend().catch(() => {})
  }
  toggle(active) {
    this.muted = !this.muted
    if (this.muted) {
      this.stopAudition()
      this.stop()
    }
    else if (active) this.start()
  }
  setLevels(levels) {
    this.levels = audioLevels(levels)
    if (!this.ctx || !this.effectsBus || !this.musicBus) return
    for (const [key, bus] of [['effects', this.effectsBus], ['music', this.musicBus]]) {
      bus.gain.cancelScheduledValues(this.ctx.currentTime)
      bus.gain.setTargetAtTime(audioGain(this.levels[key]), this.ctx.currentTime, 0.025)
    }
  }
  applyVoice() {
    if (!this.ctx || !this.engineFilter || !this.harmonicGain) return
    const now = this.ctx.currentTime
    this.engine.type = this.voice.wave
    this.engineFilter.frequency.setTargetAtTime(this.voice.cutoff, now, 0.05)
    this.harmonicGain.gain.setTargetAtTime(this.voice.bite, now, 0.05)
  }
  configure(vehicleId, parts) {
    this.stopAudition()
    this.voice = engineVoice(vehicleId, parts)
    this.driveAudio = new EngineAudioDrive(vehicleId, parts?.gears)
    this.nitroOn = this.miniOn = this.hit = this.skidding = false
    this.motorSurge = null
    this.applyVoice()
  }
  motorAt(state, now, punch = 0) {
    const { rpm, load, shift } = this.driveAudio.update(state)
    const voice = this.voice
    const rise = Math.max(0, rpm - 900) / 6800
    const wobble = Math.sin(now * 20) * voice.wobble * (0.8 - 0.55 * rise)
    const frequency = voice.base + rise * 71 * voice.pull + wobble + voice.ripple * load * rise
    this.engine.frequency.setTargetAtTime(frequency, now, shift > 0.08 ? 0.021 : 0.046)
    this.harmonic.frequency.setTargetAtTime(frequency * voice.overtone, now, 0.040)
    const throttle = rise * (0.32 + 0.68 * load)
    // Boosts add weight to the existing motor, not a separate hiss or whistle.
    this.engineFilter.frequency.setTargetAtTime(voice.cutoff * (1 + 1.13 * throttle) * (1 - 0.12 * punch), now, 0.04)
    this.harmonicGain.gain.setTargetAtTime(voice.bite * (0.68 + 0.72 * throttle) + 0.072 * punch, now, voice.decay ?? 0.05)
    return (0.041 + throttle * 0.024) * (1 - 0.58 * shift) * (1 + 0.48 * punch)
  }
  audition(vehicleId, parts) {
    this.stopAudition()
    if (this.muted) return false
    this.savedVoice = this.voice
    this.savedDriveAudio = this.driveAudio
    this.voice = engineVoice(vehicleId, parts)
    this.driveAudio = new EngineAudioDrive(vehicleId, parts?.gears)
    this.start()
    if (!this.ctx || !this.live) {
      this.stopAudition()
      return false
    }
    const start = performance.now()
    const play = (stamp) => {
      const t = Math.max(0, (stamp - start) / 1000)
      if (t >= 3.2 || this.muted) {
        this.stopAudition()
        return
      }
      const speed = t < 0.43 ? 0 : Math.min(49, (t - 0.43) * 25) * (t > 2.55 ? (3.2 - t) / 0.65 : 1)
      const now = this.ctx.currentTime
      const power = this.motorAt({ speed, time: t }, now)
      this.motor.gain.setTargetAtTime(power, now, 0.028)
      this.skid.gain.setTargetAtTime(0, now, 0.025)
      this.air.gain.setTargetAtTime(0, now, 0.025)
      this.auditionFrame = requestAnimationFrame(play)
    }
    play(start)
    return true
  }
  stopAudition() {
    if (this.auditionFrame) cancelAnimationFrame(this.auditionFrame)
    this.auditionFrame = 0
    if (!this.savedVoice) return
    this.voice = this.savedVoice
    this.driveAudio = this.savedDriveAudio
    this.savedVoice = this.savedDriveAudio = null
    this.applyVoice()
    this.stop()
  }
  clip(id, volume, rate = 1) {
    return this.live && !this.muted && this.samples && this.samples.play(id, volume, rate)
  }
  countdown(go) {
    if (!this.clip(go ? 'go' : 'count', go ? 0.39 : 0.27)) {
      this.tone(go ? 1046 : 523, go ? 0.4 : 0.15)
    }
  }
  pickup(kind) {
    if (kind === 'jump' || !this.clip('pickup', 0.26)) {
      this.tone(kind === 'jump' ? 340 : 660, 0.35, 0.06, 'triangle', 0, 1180)
    }
  }
  tone(f, len = 0.1, volume = 0.055, type = 'square', delay = 0, end = 0, bus = 'effects') {
    if (!this.live || !this.ctx) return
    const c = this.ctx,
      t = c.currentTime + delay
    const o = c.createOscillator(),
      g = c.createGain()
    o.type = type
    o.frequency.value = f
    if (end) o.frequency.exponentialRampToValueAtTime(end, t + len)
    g.gain.setValueAtTime(volume, t)
    g.gain.exponentialRampToValueAtTime(0.0001, t + len)
    o.connect(g)
    g.connect((bus === 'music' ? this.musicBus : this.effectsBus) || c.destination)
    o.onended = () => { o.disconnect(); g.disconnect() }
    o.start(t)
    o.stop(t + len)
  }
  finish(win) {
    if (!this.ctx) return
    this.ending = setTimeout(() => this.stop(), 1250)
    if (this.samples) this.samples.stop()
    this.motor.gain.cancelScheduledValues(this.ctx.currentTime)
    this.skid.gain.cancelScheduledValues(this.ctx.currentTime)
    this.air.gain.cancelScheduledValues(this.ctx.currentTime)
    this.air.gain.value = 0
    this.motor.gain.value = 0
    this.skid.gain.value = 0
    ;(win ? [523, 659, 784, 1046, 1318] : [494, 392, 330, 247]).forEach((n, i) =>
      this.tone(n, 0.47, 0.065, 'square', i * 0.13),
    )
  }
  update(r, playing) {
    if (!this.live || !this.ctx) return
    const now = this.ctx.currentTime
    const nitro = r.nitro > 0, mini = r.boost > 0
    const boostKind = nitro ? 'nitro' : mini ? 'mini' : ''
    if (nitro && !this.nitroOn) {
      this.motorSurge = { kind: 'nitro', at: now, duration: 0.31, strength: 1 }
    } else if (!nitro && mini && !this.miniOn) {
      this.motorSurge = { kind: 'mini', at: now, duration: 0.19, strength: 0.59 }
    }
    const surge = this.motorSurge
    const punch = surge?.kind === boostKind
      ? surge.strength * Math.max(0, 1 - (now - surge.at) / surge.duration) ** 2
      : 0
    const power = this.motorAt({
      speed: r.player.speed,
      time: r.time,
      drifting: r.drifting,
      nitro,
    }, now, punch)
    const hit = r.impact > 0.5
    const drifting = r.drifting && !hit
    if (hit && !this.hit && !this.clip('impact', 0.36)) this.tone(150, 0.22, 0.12, 'sawtooth', 0, 34)
    if (drifting && !this.skidding && now >= (this.nextSkid || 0)) {
      this.clip('tire', 0.21, Math.min(1.12, 0.9 + r.player.speed * 0.004))
      this.nextSkid = now + 0.35
    }
    this.skidding = drifting
    this.hit = hit
    this.nitroOn = nitro
    this.miniOn = mini
    this.air.gain.setTargetAtTime(
      r.player.speed * 0.00025 + (this.hit ? 0.09 : 0),
      now,
      0.046,
    )
    this.motor.gain.setTargetAtTime(playing ? power : 0.019, now, 0.024)
    this.skid.gain.setTargetAtTime(drifting ? 0.15 : 0, now, 0.04)
    if (!playing || this.levels.music === 0 || now < this.next) return
    const i = this.step++ % 128,
      k = i % 16
    this.next = Math.max(now, this.next) + 60 / 158 / 4
    const key = [0, -4, -7, -2, 0, 3, -4, -2][i >> 4],
      bass = 110 * Math.pow(2, key / 12)
    if (k % 4 === 0) this.tone(156, 0.18, 0.12, 'sine', 0, 33, 'music')
    if (k % 2) this.tone(bass, 0.22, 0.052, 'triangle', 0, 0, 'music')
    if (k % 4 === 2 || k === 13) this.tone(4900, 0.042, 0.009, 'square', 0, 990, 'music')
    const melody = [0, 7, 12, 15, 12, 7, 10, 7, 0, 3, 7, 15, 19, 15, 12, 7]
    if (k % 2 === 0 || k === 7 || k === 13)
      this.tone(2 * bass * Math.pow(2, melody[(k + (i >> 6) * 3) % 16] / 12), 0.24, 0.021, 'square', 0, 0, 'music')
  }
}
