import { canvas, rect, disc, line, random, round, abs, sin, cos, clamp, poly } from './draw.js'
import { DEFAULT_COURSE } from './course.js'

export const rewards = {
  turbo: { name: '加速带', base: '#c96409', edge: '#ffe562', light: '#fffcce' },
  charge: { name: '氮气 +50%', base: '#05789a', edge: '#39f5fa', light: '#d7ffff' },
  jump: { name: '飞跃', base: '#892984', edge: '#ff76ba', light: '#fff0ff' },
}

const originalLook = {
  seed: 12466, ground: '#0a2133', tunnel: '#0a1023', shoulder: '#51536a',
  stripe: '#d29446', cliffMarker: '#dd404b',
  asphalt: { forest: '#2a3249', tunnel: '#171b2b', lake: '#233851', maple: '#3b3044', town: '#25253e', cliff: '#2b3244' },
  banks: { lake: '#08334f', tunnel: '#12132c', abyss: '#061127', cliff: '#30334a' },
}
const looks = {
  akina: originalLook,
  akagi: { ...originalLook, seed: 13017, ground: '#092234', shoulder: '#395c69', stripe: '#dcb761',
    asphalt: { forest: '#213746', tunnel: '#1b243c', lake: '#233a50', maple: '#38354e', town: '#27304b', cliff: '#293348' },
    banks: { lake: '#124d66', tunnel: '#172037', abyss: '#0d1a2e', cliff: '#37314a' },
    leaves: ['#291d3f', '#553057', '#944659', '#c66b63', '#f3a377'],
    trees: [['#061c2b','#0a3545','#155569','#357685'], ['#10192e','#1d3050','#284465','#435984'], ['#0c2032','#123b4a','#245a6b','#427a85']],
  },
  myogi: { ...originalLook, seed: 13873, ground: '#232235', shoulder: '#6a5960', stripe: '#f5c578', cliffMarker: '#ee7956',
    asphalt: { forest: '#393341', tunnel: '#272434', lake: '#37374a', maple: '#4d373e', town: '#32313e', cliff: '#3d3949' },
    banks: { lake: '#263f51', tunnel: '#282435', abyss: '#151528', cliff: '#5b4c58' },
    leaves: ['#2f2333', '#52323a', '#8b473c', '#c47b47', '#efae60'],
    trees: [['#141a2b','#2b2d44','#403849','#625454'], ['#191c2e','#2a344c','#41475d','#615569'], ['#201922','#39283d','#554352','#765958']],
  },
}
export const courseLook = (id) => looks[id] || originalLook

function maple(seed, leaves = ['#391632', '#772342', '#c93c3b', '#f16b38', '#ffb54d']) {
  const c = canvas(64, 80),
    rand = random(seed)
  for (let i = 0; i < 4; i++) {
    line(c, '#201627', 30, 76, 30 + (rand() - 0.5) * 20, 24, 4)
  }
  for (let i = 0; i < 54; i++) {
    const a = i * 2.4,
      r = (54 - i) * 0.41
    const x = 32 + cos(a) * r,
      y = 31 + sin(a) * r - i * 0.17
    const size = round(6 + rand() * 4)
    disc(c, leaves[0], x, y, size)
    disc(c, leaves[1], x, y - 2, size - 1)
    disc(c, leaves[2], x - 1, y - 4, size - 3)
    for (let j = 0; j < 6; j++)
      rect(c, leaves[j % 3 ? 3 : 4], x + rand() * 8 - 5, y - rand() * 6 - 4, 3, 2)
  }
  return c.canvas
}
function house(seed) {
  const c = canvas(60, 78),
    rand = random(seed)
  rect(c, '#0b1224', 4, 14, 52, 63)
  rect(c, '#323253', 6, 19, 48, 54)
  for (let i = 0; i < 3; i++) {
    rect(c, '#101533', 6, 25 + i * 16, 48, 11)
    for (let j = 0; j < 6; j++)
      rect(c, rand() < 0.6 ? '#fcbd69' : '#3f6599', 8 + j * 8, 26 + i * 16, 5, 7)
  }
  rect(c, '#1c2546', 1, 2, 58, 21)
  rect(c, '#516190', 1, 2, 58, 3)
  rect(c, '#203a5c', 6, 5, 48, 12)
  rect(c, seed % 2 ? '#ee4662' : '#25c3c3', 1, 62, 58, 7)
  for (let i = 0; i < 6; i++) rect(c, '#fff2c6', 6 + i * 8, 63, 5, 4)
  return c.canvas
}
function rock(seed) {
  const c = canvas(62, 88), rng = random(seed)
  const ridge = 13 + round(rng() * 9), peak = 6 + round(rng() * 11)
  poly(c, '#201d2e', 0, 86, 5, 63, 11, 23, ridge, peak, 39, 14, 50, 37, 59, 83)
  poly(c, '#665363', 5, 76, 11, 26, ridge, peak + 3, 32, 22, 27, 47, 32, 81)
  poly(c, '#3d3148', 32, 22, 40, 17, 50, 40, 58, 82, 32, 81, 27, 47)
  poly(c, '#8c6b66', 11, 28, ridge, peak + 3, 32, 22, 21, 23, 15, 40)
  for (let i = 0; i < 10; i++) {
    const y = 27 + rng() * 50, x = 15 + rng() * 25
    line(c, i % 3 ? '#584653' : '#a47c70', x, y, x + 3 + rng() * 7, y + 4)
  }
  return c.canvas
}
export function scenery(look = originalLook) {
  return {
    maple: [84, 911, 61].map(seed => maple(seed, look.leaves)),
    town: [house(9), house(32)],
    rock: [18, 42, 73].map(rock),
  }
}

export function terrain(c, rows, screen, place, time, zoom, course = DEFAULT_COURSE, look = originalLook) {
  const { road } = course
  for (const { center: a, s, kind } of rows) {
    if (kind !== 'lake' && kind !== 'cliff' && kind !== 'tunnel') continue
    const b = road(s + 2)
    for (const side of [-1, 1]) {
      const bank =
        kind === 'lake' ? look.banks.lake : kind === 'tunnel' ? look.banks.tunnel : side < 0 ? look.banks.abyss : look.banks.cliff
      // Short bands follow the road on either side; the asphalt covers their seams.
      poly(
        c,
        bank,
        ...screen(place(a, -0.3, 0)),
        ...screen(place(b, 0.3, 0)),
        ...screen(place(b, 0.3, side * 48)),
        ...screen(place(a, -0.3, side * 48)),
      )
    }
  }
  for (const { center, s, kind } of rows) {
    if (kind !== 'lake' && kind !== 'cliff') continue
    for (const side of [-1, 1]) {
      for (let i = 0; i < 7; i++) {
        const d = 9 + abs(sin(s * 67 + i * 2)) * 30
        const [x, y] = screen(place(center, 0, side * d))
        if (x < -40 || x > c.canvas.width + 40 || y < 0 || y > c.canvas.height) continue
        if (kind === 'lake') {
          const shine = sin(time * 2 + s + i)
          rect(
            c,
            shine > 0.88 ? '#65b7cb' : shine > 0.4 ? '#176483' : '#0c455f',
            x + shine * 4,
            y,
            zoom * (0.38 + 0.15 * i),
            1,
          )
        } else if (side < 0) {
          rect(c, ['#ffe39f', '#9c615a', '#778dda', '#24466c'][i % 4], x, y, 1 + (i % 2), 1)
        } else {
          rect(c, i % 2 ? '#23263d' : '#424361', x, y, zoom * (1 + i * 0.2), zoom * 0.62)
          rect(c, '#585580', x, y, zoom * 0.9, 1)
        }
      }
    }
  }
}

export function pads(c, s, screen, strip, time, course = DEFAULT_COURSE) {
  const { features, road, separation, laneAt } = course
  for (const f of features) {
    if (f.s < s - 55 || f.s > s + 92) continue
    const color = rewards[f.kind],
      center = f.side * 3,
      half = f.side ? 2.2 : 5.1
    const a = road(f.s - 9),
      b = road(f.s + 1)
    a.spread = separation(f.s - 9)
    b.spread = separation(f.s + 1)
    // Pads are also drawn on the diverging half of a split.
    const pt = (d, y) => screen(road(f.s + d, laneAt(f.s + d, center + y)))
    strip(a, b, center - half, center + half, color.base)
    for (const k of [-1, 1]) {
      strip(a, b, center + k * half - 0.13, center + k * half + 0.13, color.edge)
    }
    for (let j = 0; j < 3; j++) {
      const d = j * 3 - 8.6,
        col = Math.floor(time * 8) % 3 === j ? color.light : color.edge
      poly(
        c,
        col,
        ...pt(d, -half * 0.78),
        ...pt(d + 1.12, 0),
        ...pt(d, half * 0.78),
        ...pt(d + 0.97, half * 0.78),
        ...pt(d + 2.32, 0),
        ...pt(d + 0.97, -half * 0.78),
      )
    }
    if (f.kind === 'jump') {
      for (let i = 0; i < 8; i++)
        strip(
          road(f.s + 0.22 * i),
          road(f.s + 0.22 * (i + 1)),
          -half,
          half,
          i % 2 ? '#602c64' : '#f795cd',
        )
    }
  }
}

export function routeMap(c, s, heading, view, w, h, lane, course = DEFAULT_COURSE) {
  const { road, separation, finish } = course
  // Plot a moving 300-metre excerpt of the actual road in the camera frame.
  const pts = [],
    origin = road(s),
    ca = cos(heading),
    sa = sin(heading)
  let size = 1
  for (let i = -5; i <= 55; i++) {
    const d = s + i * 5
    if (d > finish) break
    const p = road(d),
      dx = p.x - origin.x,
      dy = p.y - origin.y
    const x = dy * ca - dx * sa,
      y = -(dx * ca + dy * sa)
    pts.push({ x, y, d, branch: separation(d) * 0.85 })
    size = Math.max(size, abs(x) * 1.5, abs(y))
  }
  const scale = 32 / Math.max(size, 145),
    u = w - 26,
    v = h * 0.213
  c.globalAlpha = 0.77
  for (const width of [4, 2]) {
    for (let i = 1; i < pts.length; i++) {
      const p = pts[i - 1],
        q = pts[i]
      for (const side of p.branch || q.branch ? [-1, 1] : [0]) {
        line(
          c,
          width === 4 ? '#07102a' : p.d < s ? '#6784ad' : '#e1f5ff',
          u + p.x * scale - width / 2 + p.branch * side,
          v + p.y * scale - width / 2,
          u + q.x * scale - width / 2 + q.branch * side,
          v + q.y * scale - width / 2,
          width,
        )
      }
    }
  }
  c.globalAlpha = 1
  const marker = u + view * Math.sign(lane) * separation(s) * 0.85
  disc(c, '#08122a', marker, v, 4)
  disc(c, '#ffd831', marker, v, 2)
}
