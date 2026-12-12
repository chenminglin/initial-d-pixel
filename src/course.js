// Signed lateral coordinates are relative to travel, independent of the camera.
import { clamp, cos, sin, PI } from './draw.js'

export const GRID = -5
export const FINISH = 4860
export const zones = [
  { start: 0, name: '山顶林道', type: 'forest' },
  { start: 490, name: '红枫峡谷', type: 'maple' },
  { start: 1120, name: '月湖大桥', type: 'lake' },
  { start: 1640, name: '山腰连弯', type: 'forest' },
  { start: 2130, name: '霓虹隧道', type: 'tunnel' },
  { start: 2490, name: '湖心栈道', type: 'lake' },
  { start: 2940, name: '枫谷回旋', type: 'maple' },
  { start: 3500, name: '五连发卡', type: 'cliff' },
  { start: 4560, name: '山城冲刺', type: 'town' },
]
export function zone(s) {
  let i = zones.length - 1
  while (i > 0 && s < zones[i].start) i--
  return zones[i]
}

// The 18 scored turns are grouped into linked corners and open sections.
// The short steering-only bends below add changes of direction between drifts.
const turns = [
  [166, 84, 57],
  [374, 90, -88],
  [706, 112, 119],
  [900, 88, -76],
  [1260, 112, -114],
  [1550, 98, 96],
  [1728, 94, -109],
  [1920, 104, 136],
  [2316, 116, -82],
  [2708, 112, 112],
  [2892, 88, -84],
  [3248, 124, 182],
  [3510, 112, -155],
  [3706, 104, 163],
  [3890, 104, -166],
  [4076, 112, 161],
  [4270, 118, -170],
  [4566, 102, 80],
]
export const bends = turns.map(([start, length, degrees], index) => ({
  start,
  end: start + length,
  length,
  angle: (degrees * PI) / 180,
  dir: Math.sign(degrees),
  index,
}))

// Gentle S bends and single sweepers. Zero value and slope at each join.
const links = [
  [36, 154, 0.51, 1],
  [252, 368, -0.67, 1],
  [472, 688, 0.42, 2],
  [822, 894, 0.35, 1],
  [996, 1248, -0.59, 2],
  [1380, 1542, 0.83, 1],
  [1652, 1720, -0.42, 1],
  [1828, 1914, 0.55, 1],
  [2040, 2308, -0.34, 2],
  [2440, 2700, 0.5, 2],
  [2824, 2888, -0.36, 1],
  [2990, 3240, 0.48, 2],
  [3384, 3498, -0.72, 1],
  [4396, 4554, 0.76, 1],
  [4678, 4800, -0.48, 1],
]
export function sweep(s) {
  for (const [start, end, amplitude, repeats] of links) {
    if (s < start) break
    if (s < end) {
      const phase = ((s - start) / (end - start)) * PI
      return amplitude * sin(phase) ** 2 * (repeats === 1 ? 1 : sin(phase * 2))
    }
  }
  return 0
}

// The two halves of the road diverge smoothly around three islands.
export const splits = [
  { start: 502, end: 668, fast: -1 },
  { start: 2482, end: 2660, fast: 1 },
  { start: 3028, end: 3204, fast: -1 },
]
export function separation(s) {
  for (const fork of splits) {
    if (s < fork.start) break
    if (s < fork.end) {
      const t = clamp(Math.min(s - fork.start, fork.end - s) / 56)
      return 4.4 * (1 - cos(PI * t)) * 0.5
    }
  }
  return 0
}
export function laneAt(s, lane) {
  return lane + (lane < 0 ? -1 : 1) * separation(s)
}

// One-shot contact at the end of the painted pad. Gold is speed, cyan is energy,
// magenta is an airborne shortcut across the next stretch.
export const features = [
  { s: 81, side: 0, kind: 'turbo' },
  { s: 303, side: 1, kind: 'charge' },
  ...splits
    .map((f) => [
      { s: f.start + 65, side: f.fast, kind: 'turbo' },
      { s: f.start + 65, side: -f.fast, kind: 'charge' },
    ])
    .reduce((a, b) => a.concat(b), []),
  { s: 1050, side: 0, kind: 'jump' },
  { s: 1166, side: -1, kind: 'turbo' },
  { s: 1440, side: 1, kind: 'jump' },
  { s: 2086, side: -1, kind: 'charge' },
  { s: 2198, side: 1, kind: 'turbo' },
  { s: 2248, side: -1, kind: 'turbo' },
  { s: 3424, side: 0, kind: 'jump' },
  { s: 4458, side: 1, kind: 'turbo' },
  { s: 4746, side: -1, kind: 'turbo' },
  { s: 4806, side: 1, kind: 'turbo' },
].sort((a, b) => a.s - b.s)

export function jumpHeight(car) {
  return car.flight > 0 ? 3.7 * sin((PI * car.flight) / 0.94) : 0
}
