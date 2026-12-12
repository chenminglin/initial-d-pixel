// Gesture-unlocked Web Audio. A short original 16-step sequence, engine and tyre noise.
export class Sound {
  constructor() {
    this.muted = false
    this.live = false
    this.step = 0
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
        filter.frequency.value = 380
        this.engine.connect(filter)
        filter.connect(this.motor)
        this.engine.start()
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
      this.ctx.resume().catch(() => {})
      this.next = this.ctx.currentTime
    } catch (e) {
      this.stop()
    }
  }
  stop() {
    this.live = false
    if (this.ctx) this.ctx.suspend().catch(() => {})
  }
  toggle(active) {
    this.muted = !this.muted
    if (this.muted) this.stop()
    else if (active) this.start()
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
    this.engine.frequency.setTargetAtTime(
      40 + r.player.speed * 1.85 + (r.player.speed % 15) * 2 + Math.sin(now * 18) * 2,
      now,
      0.07,
    )
    const boost = r.boost > 0 || r.nitro > 0
    if (boost && !this.jet) this.tone(96, 0.42, 0.11, 'triangle', 0, 760)
    if (r.impact > 0.5 && !this.hit) this.tone(150, 0.22, 0.12, 'sawtooth', 0, 34)
    this.hit = r.impact > 0.5
    this.jet = boost
    this.air.gain.setTargetAtTime(
      (boost ? 0.059 : 0) + r.player.speed * 0.00025 + (this.hit ? 0.09 : 0),
      now,
      0.046,
    )
    this.motor.gain.setTargetAtTime(playing ? 0.042 : 0.019, now, 0.04)
    this.skid.gain.setTargetAtTime(r.drifting ? 0.17 : 0, now, 0.04)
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
