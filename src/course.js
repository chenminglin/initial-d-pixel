// Each route owns its geometry and track events. Distances are metres
// from the start stripe, and signed lateral offsets follow travel.
import { clamp, cos, sin, PI, floor, mix } from './draw.js'

export const GRID = -5
export const FINISH = 4860
const akina = {
  id: 'akina', name: '秋名山', description: '湖畔分岔，末段五连发卡弯。',
  finish: FINISH,
  zones: [
    { start: 0, name: '山顶林道', type: 'forest' },
    { start: 490, name: '红枫峡谷', type: 'maple' },
    { start: 1120, name: '月湖大桥', type: 'lake' },
    { start: 1640, name: '山腰连弯', type: 'forest' },
    { start: 2130, name: '霓虹隧道', type: 'tunnel' },
    { start: 2490, name: '湖心栈道', type: 'lake' },
    { start: 2940, name: '枫谷回旋', type: 'maple' },
    { start: 3500, name: '五连发卡', type: 'cliff' },
    { start: 4560, name: '山城冲刺', type: 'town' },
  ],
  turns: [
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
  ],
  links: [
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
  ],
  splits: [
    { start: 502, end: 668, fast: -1 },
    { start: 2482, end: 2660, fast: 1 },
    { start: 3028, end: 3204, fast: -1 },
  ],
  pads: [
    { s: 81, side: 0, kind: 'turbo' },
    { s: 303, side: 1, kind: 'charge' },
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
  ],
}

// Long radius turns in linked pairs; three open straights to carry speed.
const akagi = {
  id: 'akagi', name: '赤城山', description: '高速长弯，穿越湖岸与隧道。',
  finish: 4380,
  zones: [
    { start: 0, name: '高原林道', type: 'forest' },
    { start: 540, name: '大沼湖岸', type: 'lake' },
    { start: 1180, name: '枫林双弯', type: 'maple' },
    { start: 1700, name: '东岭隧道', type: 'tunnel' },
    { start: 2220, name: '风口长坡', type: 'cliff' },
    { start: 2830, name: '白桦林道', type: 'forest' },
    { start: 3290, name: '镜湖长桥', type: 'lake' },
    { start: 3930, name: '山麓灯街', type: 'town' },
  ],
  turns: [
    [150, 128, -58], [368, 146, 86],
    [834, 150, -96], [1080, 126, 72], [1300, 142, -81],
    [1620, 148, 107], [1902, 130, -62],
    [2380, 144, 83], [2610, 128, -95], [2840, 136, 60],
    [3090, 140, -87], [3550, 152, 99], [3790, 134, -75],
    [4040, 146, 80],
  ],
  links: [
    [18, 138, -0.26, 1], [540, 810, 0.4, 2], [990, 1070, -0.25, 1],
    [1454, 1600, 0.52, 1], [1780, 1890, 0.31, 1], [2040, 2360, -0.55, 2],
    [2746, 2828, -0.3, 1], [2980, 3080, 0.38, 1], [3244, 3530, 0.46, 2],
    [3940, 4028, -0.26, 1], [4200, 4320, 0.35, 1],
  ],
  splits: [
    { start: 576, end: 770, fast: 1 },
    { start: 2112, end: 2310, fast: -1 },
    { start: 3286, end: 3488, fast: 1 },
  ],
  pads: [
    { s: 66, side: 0, kind: 'turbo' }, { s: 318, side: -1, kind: 'charge' },
    { s: 1018, side: -1, kind: 'turbo' }, { s: 1240, side: 1, kind: 'charge' },
    { s: 1496, side: 0, kind: 'jump' }, { s: 1568, side: -1, kind: 'turbo' },
    { s: 1810, side: 1, kind: 'turbo' }, { s: 2064, side: 1, kind: 'charge' },
    { s: 2550, side: 0, kind: 'turbo' }, { s: 2768, side: -1, kind: 'charge' },
    { s: 3010, side: 0, kind: 'jump' }, { s: 3726, side: 1, kind: 'turbo' },
    { s: 3960, side: -1, kind: 'turbo' }, { s: 4230, side: 0, kind: 'turbo' },
  ],
}

// Switchbacks alternate in tight clusters, with short breathers for nitro.
const myogi = {
  id: 'myogi', name: '妙义山', description: '岩壁急弯，连续反打调整节奏。',
  finish: 3840,
  zones: [
    { start: 0, name: '山门枫道', type: 'maple' },
    { start: 420, name: '断崖三折', type: 'cliff' },
    { start: 970, name: '西峰石廊', type: 'tunnel' },
    { start: 1340, name: '杉林折返', type: 'forest' },
    { start: 1940, name: '岩峰天路', type: 'cliff' },
    { start: 2480, name: '谷底溪桥', type: 'lake' },
    { start: 2860, name: '红叶急降', type: 'maple' },
    { start: 3530, name: '山门夜市', type: 'town' },
  ],
  turns: [
    [138, 90, 94], [326, 100, -131], [506, 98, 147], [686, 110, -157],
    [888, 96, 128], [1276, 118, -168], [1468, 94, 115],
    [1660, 96, -121], [1876, 110, 153], [2060, 106, -162],
    [2248, 104, 145], [2438, 100, -113],
    [2820, 106, 136], [3012, 108, -169], [3196, 114, 172],
    [3390, 102, -144], [3594, 94, 99],
  ],
  links: [
    [28, 132, 0.39, 1], [236, 318, -0.32, 1], [804, 880, 0.28, 1],
    [996, 1266, -0.42, 2], [1570, 1650, -0.31, 1], [1766, 1860, 0.4, 1],
    [2170, 2240, -0.25, 1], [2548, 2806, 0.55, 2], [2934, 3002, -0.24, 1],
    [3500, 3586, 0.32, 1], [3696, 3800, -0.4, 1],
  ],
  splits: [
    { start: 1030, end: 1218, fast: 1 },
    { start: 2574, end: 2760, fast: -1 },
  ],
  pads: [
    { s: 62, side: 0, kind: 'turbo' }, { s: 266, side: 1, kind: 'charge' },
    { s: 460, side: -1, kind: 'turbo' }, { s: 644, side: 1, kind: 'charge' },
    { s: 834, side: -1, kind: 'turbo' }, { s: 1428, side: -1, kind: 'charge' },
    { s: 1600, side: 1, kind: 'turbo' }, { s: 1790, side: 0, kind: 'jump' },
    { s: 2020, side: 1, kind: 'charge' }, { s: 2200, side: -1, kind: 'turbo' },
    { s: 2388, side: 1, kind: 'charge' }, { s: 2964, side: 1, kind: 'turbo' },
    { s: 3154, side: -1, kind: 'charge' }, { s: 3348, side: 1, kind: 'turbo' },
    { s: 3720, side: -1, kind: 'turbo' }, { s: 3780, side: 1, kind: 'turbo' },
  ],
}

function ease(t) {
  t = clamp(t)
  if (t < 0.2) return (t * t) / 0.32
  if (t > 0.8) return 1 - ((1 - t) * (1 - t)) / 0.32
  return (t - 0.1) / 0.8
}

function buildCourse({ id, name, description, finish, zones, turns, links, splits, pads }) {
  const features = [
    ...pads,
    ...splits.flatMap(f => [
      { s: f.start + 65, side: f.fast, kind: 'turbo' },
      { s: f.start + 65, side: -f.fast, kind: 'charge' },
    ]),
  ].sort((a, b) => a.s - b.s)
  const bends = turns.map(([start, length, degrees], index) => ({
    start,
    end: start + length,
    length,
    angle: (degrees * PI) / 180,
    dir: Math.sign(degrees),
    index,
  }))
  // Race-local state (cursor, timers, scores) lives on cars, never on
  // the course data shared by concurrent races and map previews.
  for (const rows of [zones, bends, splits, features]) {
    rows.forEach(Object.freeze)
    Object.freeze(rows)
  }
  function zone(s) {
    let i = zones.length - 1
    while (i > 0 && s < zones[i].start) i--
    return zones[i]
  }
  function sweep(s) {
    for (const [start, end, amplitude, repeats] of links) {
      if (s < start) break
      if (s < end) {
        const phase = ((s - start) / (end - start)) * PI
        return amplitude * sin(phase) ** 2 * (repeats === 1 ? 1 : sin(phase * 2))
      }
    }
    return 0
  }
  function separation(s) {
    for (const fork of splits) {
      if (s < fork.start) break
      if (s < fork.end) {
        const t = clamp(Math.min(s - fork.start, fork.end - s) / 56)
        return 4.4 * (1 - cos(PI * t)) * 0.5
      }
    }
    return 0
  }
  function laneAt(s, lane) {
    return lane + (lane < 0 ? -1 : 1) * separation(s)
  }
  // Hermite centre-line sampled by arc length. Keep heading unwrapped across hairpins.
  const samples = []
  let x = 0,
    y = 0,
    angle = -PI / 2
  for (let m = -200; m <= finish + 200; m++) {
    let heading = -PI / 2 + sweep(m)
    for (const turn of bends) heading += turn.angle * ease((m - turn.start) / turn.length)
    if (samples.length) {
      x += cos((angle + heading) / 2)
      y += sin((angle + heading) / 2)
    }
    samples.push({ x, y, heading })
    angle = heading
  }
  function road(s, offset = 0) {
    s = clamp(s, -199, finish + 199)
    const i = floor(s),
      a = samples[i + 200],
      b = samples[i + 201],
      t = s - i
    const h = mix(a.heading, b.heading, t),
      u = t * (1 - t)
    return {
      x:
        mix(a.x, b.x, t) +
        u * ((1 - t) * cos(a.heading) - t * cos(b.heading) + (2 * t - 1) * (b.x - a.x)) -
        sin(h) * offset,
      y:
        mix(a.y, b.y, t) +
        u * ((1 - t) * sin(a.heading) - t * sin(b.heading) + (2 * t - 1) * (b.y - a.y)) +
        cos(h) * offset,
      h,
    }
  }
  return Object.freeze({
    id, name, description, grid: GRID, finish, zones, bends, splits, features,
    road, zone, sweep, separation, laneAt,
  })
}

export const COURSES = Object.freeze([akina, akagi, myogi].map(buildCourse))
export const DEFAULT_COURSE = COURSES[0]
export const courseById = id => COURSES.find(course => course.id === id)
export const { zones, bends, splits, features, road, zone, sweep, separation, laneAt } = DEFAULT_COURSE

export function jumpHeight(car) {
  return car.flight > 0 ? 3.7 * sin((PI * car.flight) / 0.94) : 0
}
