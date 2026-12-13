// A fixed, short release of pressure: broad-band noise with a quick valve
// onset and a darker tail. No oscillator or rising-pitch sweep.
export function makeNitroAir(out, rate) {
  let seed = 0x2e22e2d1, fast = 0, mid = 0, low = 0, peak = 0
  const coefficient = hz => 1 - Math.exp(-2 * Math.PI * hz / rate)
  const middle = coefficient(610), sub = coefficient(135)
  for (let i = 0; i < out.length; i++) {
    const t = i / rate
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    const noise = seed / 2147483648 - 1
    low += sub * (noise - low)
    mid += middle * (noise - mid)
    fast += coefficient(890 + 1180 * Math.exp(-t / 0.075)) * (noise - fast)
    const envelope = Math.min(1, t / 0.015) * Math.exp(-t / 0.137) *
      Math.min(1, (out.length - 1 - i) / (0.056 * rate))
    const valve = 0.18 * Math.exp(-Math.pow((t - 0.027) / 0.015, 2))
    out[i] = envelope * ((mid - low) * 1.70 + (fast - mid) * (0.36 + valve))
    peak = Math.max(peak, Math.abs(out[i]))
  }
  if (peak > 0) for (let i = 0; i < out.length; i++) out[i] *= 0.56 / peak
}
