import { canvas, rect, disc, line, random, round, abs, sin, cos, clamp, poly } from './draw.js'
import { features, laneAt, separation, FINISH } from './course.js'
import { road } from './race.js'

export const rewards = {
  turbo: { name: '加速带', base: '#c96409', edge: '#ffe562', light: '#fffcce' },
  charge: { name: '氮气 +50%', base: '#05789a', edge: '#39f5fa', light: '#d7ffff' },
  jump: { name: '飞跃', base: '#892984', edge: '#ff76ba', light: '#fff0ff' },
}

function maple(seed) {
  const c = canvas(64, 80),
    rand = random(seed)
  for (let i = 0; i < 4; i++) {
    line(c, '#201627', 30, 76, 30 + (rand() - 0.5) * 20, 24, 4)
  }
  const leaves = ['#391632', '#772342', '#c93c3b', '#f16b38', '#ffb54d']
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
export function scenery() {
  return { maple: [maple(84), maple(911), maple(61)], town: [house(9), house(32)] }
}

export function terrain(c, rows, screen, place, time, zoom) {
  for (const { center: a, s, kind } of rows) {
    if (kind !== 'lake' && kind !== 'cliff' && kind !== 'tunnel') continue
    const b = road(s + 2)
    for (const side of [-1, 1]) {
      const bank =
        kind === 'lake' ? '#08334f' : kind === 'tunnel' ? '#12132c' : side < 0 ? '#061127' : '#30334a'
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

export function pads(c, s, screen, strip, time) {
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

export function routeMap(c, s, heading, view, w, h, lane) {
  // Plot a moving 300-metre excerpt of the actual road in the camera frame.
  const pts = [],
    origin = road(s),
    ca = cos(heading),
    sa = sin(heading)
  let size = 1
  for (let i = -5; i <= 55; i++) {
    const d = s + i * 5
    if (d > FINISH) break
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
