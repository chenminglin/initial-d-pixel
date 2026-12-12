export const TAU = Math.PI * 2,
  { sin, cos, round, abs, floor, min, max, PI } = Math
export const clamp = (v, a = 0, b = 1) => min(b, max(a, v))
export const mix = (a, b, t) => a + (b - a) * t
export function random(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}
export function canvas(w, h) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d')
  ctx.imageSmoothingEnabled = false
  return ctx
}
export function rect(c, col, x, y, w = 1, h = 1) {
  c.fillStyle = col
  c.fillRect(round(x), round(y), round(w), round(h))
}
export function poly(c, col, ...pairs) {
  c.fillStyle = col
  c.beginPath()
  for (let i = 0; i < pairs.length; i += 2) c.lineTo(round(pairs[i]), round(pairs[i + 1]))
  c.closePath()
  c.fill()
}
export function line(c, col, x, y, X, Y, w = 1) {
  const n = max(1, abs(round(X) - round(x)), abs(round(Y) - round(y)))
  c.fillStyle = col
  for (let i = 0; i <= n; i++) c.fillRect(round(mix(x, X, i / n)), round(mix(y, Y, i / n)), w, w)
}
export function glow(c, x, y, r, color, opacity = 1, ratio = 1) {
  c.save()
  c.translate(x, y)
  c.scale(1, ratio)
  c.globalCompositeOperation = 'lighter'
  c.globalAlpha *= opacity
  const g = c.createRadialGradient(0, 0, 0, 0, 0, r)
  for (const [a, v] of [
    [0, 1],
    [0.21, 0.54],
    [0.6, 0.14],
    [1, 0],
  ])
    g.addColorStop(a, 'rgba(' + color + ',' + v + ')')
  rect(c, g, -r, -r, 2 * r, 2 * r)
  c.restore()
}
export function disc(c, col, x, y, r) {
  for (let i = -r; i <= r; i++) {
    const d = round(Math.sqrt(r * r - i * i))
    rect(c, col, x - d, y + i, 2 * d + 1)
  }
}
export function pine(c, x, y, h, palette, rand) {
  const [edge, base, lit, peak] = palette
  rect(c, edge, x - 1, y - h * 0.66, 3, h * 0.7)
  for (let layer = 0; layer < 6; layer++) {
    const cy = y - h + layer * h * 0.125,
      w = h * (0.04 + layer * 0.031)
    for (let i = 0; i <= h * 0.29; i++) {
      const a = i / (h * 0.29),
        d = (a * 0.95 + 0.2 * rand()) * w
      rect(c, edge, x - d, cy + i, 2 * d + 1)
      rect(c, base, x - d, cy + i, d * (1 + rand() * 0.7) + 1)
      if (rand() > 0.25) rect(c, lit, x - d, cy + i, d * rand() + 1)
      if (rand() > 0.45) rect(c, peak, x - d, cy + i, 1 + rand() * d * 0.3)
    }
  }
}
export const forest = ['#050b1d', '#07172a', '#0f3246', '#205168']
const embedded = typeof __STACKS__ === 'undefined' ? {} : __STACKS__
export async function images(names) {
  const art = {}
  await Promise.all(
    names.map(
      (name) =>
        new Promise((ok, fail) => {
          const img = new Image()
          img.onload = () => {
            art[name] = img
            ok()
          }
          img.onerror = () => fail(new Error(name))
          img.src = embedded[name] || './art/' + name + '.png'
        }),
    ),
  )
  return art
}
