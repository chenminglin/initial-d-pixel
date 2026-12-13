import { samples } from './sfx-clips.js'
import { makeNitroAir } from './nitro-air.js'

// Decode bundled clips after the first audio gesture. No runtime requests and
// a missing/unsupported sample never prevents the built-in synth from playing.
export class SampleBank {
  constructor(context, destination = context.destination) {
    this.context = context
    this.destination = destination
    this.buffers = new Map()
    this.active = new Set()
    const rate = context.sampleRate
    const nitro = context.createBuffer(1, Math.round(rate * 0.46), rate)
    makeNitroAir(nitro.getChannelData(0), rate)
    this.buffers.set('nitro', nitro)
    for (const [id, encoded] of Object.entries(samples)) {
      try {
        const bytes = Uint8Array.from(atob(encoded), c => c.charCodeAt(0))
        const task = context.decodeAudioData(bytes.buffer, buffer => {
          if (buffer) this.buffers.set(id, buffer)
        }, () => {})
        if (task && typeof task.catch === 'function') task.catch(() => {})
      } catch (_) {}
    }
  }
  play(id, volume, rate = 1) {
    const buffer = this.buffers.get(id)
    if (!buffer || this.active.size >= 6 || this.context.state !== 'running') return false
    const c = this.context
    const source = c.createBufferSource(), gain = c.createGain()
    source.buffer = buffer
    source.playbackRate.value = rate
    gain.gain.value = volume
    source.connect(gain)
    gain.connect(this.destination)
    this.active.add(source)
    source.onended = () => {
      this.active.delete(source)
      source.disconnect()
      gain.disconnect()
    }
    source.start()
    return true
  }
  stop() {
    for (const source of this.active) source.stop()
    this.active.clear()
  }
}
