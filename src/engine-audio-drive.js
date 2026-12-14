// Synthetic tachometer for the sound mixer only. The shift points are
// speeds (m/s) on the game's roads, not manufacturer specifications.
const shiftSpeeds = [14, 24, 35, 48, 62, 78]
const profiles = new Map([
  // idle rpm, rev ceiling, road speed multiplier
  ['ae86', [850, 7900, 1]],
  ['fc3s', [880, 7800, 1.03]],
  ['fd3s', [900, 8000, 1.06]],
  ['gc8', [820, 7300, 1.02]],
  ['r32', [830, 7500, 1.05]],
  ['ap1', [890, 8000, 0.99]],
  ['ea11r', [900, 7600, 0.94]],
  ['levin', [870, 7750, 0.98]],
  ['ek9', [910, 8000, 0.97]],
  ['evo4', [840, 7450, 1.04]],
  ['sxe10', [850, 7650, 1.025]],
])
const clamp = (x, min, max) => Math.max(min, Math.min(max, x))
const cutDuration = 0.125

export class EngineAudioDrive {
  constructor(vehicleId = 'ae86', gearing = 'stock') {
    const [idle, ceiling, ratio] = profiles.get(vehicleId) || [850, 7600, 1]
    this.idle = idle
    this.ceiling = ceiling
    const gearingScale = gearing === 'short' ? 0.9 : gearing === 'long' ? 1.1 : gearing === 'mountain' ? 0.95 : 1
    const gearSteps = gearing === 'close' ? [1, .99, .97, .95, .93, .92]
      : gearing === 'hill' ? [1, .99, .95, .93, .98, 1]
      : gearing === 'sprint' ? [.92, .9, .89, .92, .96, 1]
      : gearing === 'overdrive' ? [1, 1.02, 1.05, 1.1, 1.14, 1.18] : null
    this.limits = shiftSpeeds.map((s, i) => s * ratio *
      (gearSteps?.[i] ?? gearingScale))
  }

  update({ speed, time, drifting = false, nitro = false }) {
    speed = Number.isFinite(speed) ? clamp(speed, 0, 100) : 0
    time = Number.isFinite(time) ? Math.max(0, time) : this.time ?? 0
    const reset = this.time === undefined || time < this.time
    const elapsed = reset ? 0 : time - this.time
    const dt = Math.min(0.1, elapsed)
    if (!reset && dt === 0) return this.snapshot()
    if (reset) {
      // A restart or first update after unmuting can arrive in any gear.
      this.gear = 1
      this.cut = 0
    } else {
      this.cut = Math.max(0, this.cut - elapsed)
      // Enter a lower gear only well below the last upshift. A wall hit
      // may cross several bands; never replay a queue of fake shifts.
      while (this.gear > 1 && speed < this.limits[this.gear - 2] * 0.78) {
        this.gear--
        this.cut = 0
      }
    }
    while (this.gear < this.limits.length && speed >= this.limits[this.gear - 1]) {
      this.gear++
      if (!reset) this.cut = cutDuration
    }

    // Use actual elapsed time for acceleration, but cap filter steps after
    // a dropped frame. Repeated countdown frames do not advance the engine.
    const acceleration = elapsed > 0 ? clamp((speed - this.speed) / elapsed, -25, 25) : 0
    const moving = Math.min(1, speed / 6)
    const load = clamp(0.07 + 0.39 * moving + 0.021 * acceleration +
      moving * ((drifting ? 0.2 : 0) + (nitro ? 0.42 : 0)), 0, 1)
    const revs = speed / this.limits[this.gear - 1]
    const slip = moving * ((drifting ? 480 : 0) + (nitro ? 170 : 0))
    const rpm = Math.min(this.ceiling, this.idle + (this.ceiling - this.idle - 300) * revs + slip)
    if (reset) {
      this.rpm = rpm
      this.load = load
    } else {
      const response = this.cut > 0 ? 0.023 : 0.05
      this.rpm += (rpm - this.rpm) * (1 - Math.exp(-dt / response))
      this.load += (load - this.load) * (1 - Math.exp(-dt / 0.07))
    }
    this.time = time
    this.speed = speed
    return this.snapshot()
  }

  snapshot() {
    return { rpm: this.rpm, load: this.load, shift: this.cut / cutDuration, gear: this.gear }
  }
}
