import { SampleBank } from './sfx.js'

// Gesture-unlocked Web Audio; retain the original music and reactive engine.
const stockVoice = { base: 40, pull: 1.85, ripple: 2, wobble: 2, cutoff: 380, bite: 0, overtone: 2, wave: 'sawtooth' }
const engines = {
  ae86: stockVoice,
  fd3s: { ...stockVoice, base: 53, pull: 1.98, ripple: 1.15, wobble: 0.8, cutoff: 510, bite: 0.24, overtone: 2.5, wave: 'triangle' },
  fc3s: { ...stockVoice, base: 50, pull: 1.9, ripple: 1.25, wobble: 1, cutoff: 470, bite: 0.18, overtone: 2.5, wave: 'triangle' },
  gc8: { ...stockVoice, base: 34, pull: 1.58, wobble: 3.6, cutoff: 325, bite: 0.2, overtone: 1.5 },
}
const exhausts = {
  stock: { base: 0, cutoff: 1, bite: 0 },
  street: { base: -5, cutoff: 0.76, bite: 0.15 },
  race: { base: -2, cutoff: 1.65, bite: 0.23 },
}
export function engineVoice(vehicleId, parts = {}) {
  const engine = engines[vehicleId] || stockVoice
  const exhaust = exhausts[parts.exhaust] || exhausts.stock
  const sport = parts.engine === 'sport'
  return {
    ...engine, base: engine.base + exhaust.base, pull: engine.pull * (sport ? 1.1 : 1),
    cutoff: engine.cutoff * exhaust.cutoff * (sport ? 1.07 : 1),
    bite: Math.min(0.48, engine.bite + exhaust.bite),
  }
}

export class Sound {
  constructor() {
    this.muted = false
    this.live = false
    this.step = 0
    this.voice = stockVoice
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
        this.samples = new SampleBank(c)
        const channel = (g) => {
          const gain = c.createGain()
          gain.gain.value = g
          gain.connect(c.destination)
          return gain
        }
        this.motor = channel(0.025)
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
        this.air = channel(0)
        this.skid = channel(0)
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
    this.jet = this.hit = this.skidding = false
    this.applyVoice()
  }
  motorAt(speed, now) {
    const voice = this.voice
    const frequency = voice.base + speed * voice.pull + (speed % 15) * voice.ripple + Math.sin(now * 18) * voice.wobble
    this.engine.frequency.setTargetAtTime(frequency, now, 0.07)
    this.harmonic.frequency.setTargetAtTime(frequency * voice.overtone, now, 0.07)
  }
  audition(vehicleId, parts) {
    this.stopAudition()
    if (this.muted) return false
    this.savedVoice = this.voice
    this.voice = engineVoice(vehicleId, parts)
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
      this.motorAt(speed, now)
      this.motor.gain.setTargetAtTime(0.042, now, 0.035)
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
    this.savedVoice = null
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
  tone(f, len = 0.1, volume = 0.055, type = 'square', delay = 0, end = 0) {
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
    g.connect(c.destination)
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
    this.motorAt(r.player.speed, now)
    const boost = r.boost > 0 || r.nitro > 0
    const hit = r.impact > 0.5
    const drifting = r.drifting && !hit
    if (boost && !this.jet && !this.clip('turbo', r.nitro > 0 ? 0.37 : 0.22, r.nitro > 0 ? 1 : 1.16)) {
      this.tone(96, 0.42, 0.11, 'triangle', 0, 760)
    }
    if (hit && !this.hit && !this.clip('impact', 0.36)) this.tone(150, 0.22, 0.12, 'sawtooth', 0, 34)
    if (drifting && !this.skidding && now >= (this.nextSkid || 0)) {
      this.clip('tire', 0.21, Math.min(1.12, 0.9 + r.player.speed * 0.004))
      this.nextSkid = now + 0.35
    }
    this.skidding = drifting
    this.hit = hit
    this.jet = boost
    this.air.gain.setTargetAtTime(
      (boost ? 0.059 : 0) + r.player.speed * 0.00025 + (this.hit ? 0.09 : 0),
      now,
      0.046,
    )
    this.motor.gain.setTargetAtTime(playing ? 0.042 : 0.019, now, 0.04)
    this.skid.gain.setTargetAtTime(drifting ? 0.15 : 0, now, 0.04)
    if (!playing || now < this.next) return
    const i = this.step++ % 128,
      k = i % 16
    this.next = Math.max(now, this.next) + 60 / 158 / 4
    const key = [0, -4, -7, -2, 0, 3, -4, -2][i >> 4],
      bass = 110 * Math.pow(2, key / 12)
    if (k % 4 === 0) this.tone(156, 0.18, 0.12, 'sine', 0, 33)
    if (k % 2) this.tone(bass, 0.22, 0.052, 'triangle')
    if (k % 4 === 2 || k === 13) this.tone(4900, 0.042, 0.009, 'square', 0, 990)
    const melody = [0, 7, 12, 15, 12, 7, 10, 7, 0, 3, 7, 15, 19, 15, 12, 7]
    if (k % 2 === 0 || k === 7 || k === 13)
      this.tone(2 * bass * Math.pow(2, melody[(k + (i >> 6) * 3) % 16] / 12), 0.24, 0.021, 'square')
  }
}
