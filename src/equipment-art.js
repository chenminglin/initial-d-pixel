import { paints, alloys } from './part-palette.js'

// Decorative part illustrations. Geometry and paint values are internal,
// not built from saved state, labels, or remote content.
const hex = n => '#' + n.toString(16).padStart(6, '0')
const path = (d, fill, stroke = '#0b1421') => `<path d="${d}" fill="${fill}" stroke="${stroke}"/>`
const line = (d, stroke, width = 1) => `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${width}"/>`
const circle = (x, y, r, fill, stroke = '#0b1421') =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="${stroke}"/>`
const ellipse = (x, y, rx, ry, fill, stroke = '#0b1421') =>
  `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}" stroke="${stroke}"/>`
const steel = '#93aac0', shine = '#d2e7f4', dark = '#364e68', ink = '#172a3f'

function paint(option) {
  const stripe = option === 'livery'
  const color = hex(paints[option] ?? (stripe ? 0xffb522 : 0x708296))
  return path('M8 27 25 10 51 10 57 19 38 36 12 36Z', dark) +
    path('M8 27 25 10 51 10 55 16 37 32 12 32Z', color, steel) +
    (stripe ? path('M17 31 34 11h8L25 31Z', '#f2f4f4', 'none') +
      path('M23 31 40 11h4L27 31Z', '#182232', 'none')
      : line('M14 25 27 13h19m-30 15 8-7', '#ffffff78', 1.5)) +
    line('M15 35h21l15-13', '#a6c2d699')
}
function wheel(option) {
  const [face, shadow, rim] = (alloys[option] ?? alloys.silver).map(hex)
  const spokes = ['bronze', 'champagne'].includes(option) ? 6 : option === 'white' ? 8 : 5
  return ellipse(28, 25, 16, 17, ink, steel) + ellipse(35, 23, 16, 17, '#141f2e', dark) +
    ellipse(35, 23, 13, 14, face, rim) + ellipse(35, 23, 10.8, 11.8, shadow, rim) +
    Array.from({length: spokes}, (_, i) =>
      `<path transform="rotate(${i * 360 / spokes} 35 23)" d="M33.6 23 33 12h4l-.6 11Z" fill="${face}" stroke="${rim}" stroke-width=".55"/>`).join('') +
    circle(35, 23, 3, rim, shadow) + line('M17 16l6-2m-8 7 5-2m-5 7 5-2m-3 7 5-2', steel)
}
function body(option) {
  switch (option) {
    case 'wing':
      return path('M18 28h31l4 6H13Z', dark) + path('M22 18h5l-2 12h-6Zm20-2h5l1 13h-6Z', steel) +
        path('M6 17 18 10h36l5 3-8 7H9Z', '#2f7d98', shine) + line('M9 17h42l7-4', '#81d8e1', 2)
    case 'ducktail':
      return path('M8 28 15 19 44 14l10-2 4 8-9 10-32 7Z', dark) +
        path('M8 28 15 19l20 1 19-8-6 12-31 10Z', '#638aac', steel) +
        line('M15 19l20 1 19-8M19 30l25-6', shine)
    case 'skirt':
      return path('M6 23 47 14l12 5-6 9-39 9-8-6Z', ink, steel) +
        path('M6 23 47 14l12 5-46 10Z', dark, steel) + line('M14 33l37-8 4-4', '#6bcee1', 1.5)
    default: {
      const special = option === 'special'
      return path('M6 22 16 13l7 2-1 7 22 2 8-10 6 6-5 12-13 6-26-3-8-4Z', dark, steel) +
        path('M6 22l8 7 26 3 12-6 6-6-5 12-13 6-26-3-8-4Z', special ? '#ab6423' : '#326c90', steel) +
        line('M9 27l6 5 25 3 12-6', special ? '#ffd27a' : '#8ad7e8', 1.6)
    }
  }
}
function tip(option) {
  if (option === 'carbon') return path('M7 18h17l12-6 22 4-2 18-23 2-12-8H7Z', dark, steel) +
    path('m36 12 22 4-2 18-23 2Z', '#506277', steel) +
    path('m39 17 13 2-1 10-13 2Z', '#101a26', steel) + line('M22 18l-4 10m9-13-4 15m8-17-4 19', steel)
  const titanium = option === 'titanium'
  return path('M8 19 39 15l9 16-39-2Z', dark, steel) +
    path('M19 15 46 10l4 22-27 4Z', titanium ? '#7565ae' : steel, shine) +
    ellipse(48, 21, 9, 11, titanium ? '#3fa9d0' : steel, shine) +
    ellipse(48, 21, 5.6, 7.6, ink, titanium ? '#b9aeff' : dark) +
    (titanium ? line('M24 17 40 14m-13 7 12-2', '#efae70', 1.7)
      : ellipse(35, 28, 9, 9, steel, shine) + ellipse(35, 28, 5.5, 5.6, ink, dark))
}
function engine(option) {
  const sport = option === 'sport', color = sport ? '#dc6450' : '#40b3b9'
  return path('M10 21 26 15l26 5 3 11-8 9-23-2-11-8H6v-8Z', dark, steel) +
    path('M17 14 28 8l23 5 1 11-10 5-25-5Z', color, shine) +
    path('m17 20 25 5 10-6v5l-10 5-25-5Z', sport ? '#8f3937' : '#2b677a', 'none') +
    line('M23 14l20 4m-22 0 20 4', shine, 1.5) +
    line('M22 29v4l6 4m1-7v5l6 4m2-8v6l4 2', steel, 2) +
    (sport ? ellipse(49, 30, 8, 7, '#b7c9d8', steel) + circle(49, 30, 3.5, ink, shine)
      : path('M45 30h12v6l-5 3h-8Z', steel, shine) + line('M46 34h8', '#73dfe0', 1.6))
}
function gears(option) {
  const spec = {
    short: [11,8,'#ffc276'],
    long: [8,12,'#84ccef'],
    close: [11,10,'#79dace'],
    mountain: [13,8,'#c3adf2'],
  }
  const [a,b,accent] = spec[option] ?? spec.close
  const cog = (x,y,r,color) => {
    const vertices = Array.from({ length: 32 }, (_, i) => {
      const theta = Math.PI * i / 16, radius = i % 4 < 2 ? r : r - 2.6
      return (x + Math.cos(theta) * radius).toFixed(1) + ' ' + (y + Math.sin(theta) * radius).toFixed(1)
    })
    const d = 'M' + vertices.join('L') + 'Z'
    return `<g transform="translate(-2 2)">${path(d, dark, steel)}</g>` +
      path(d, color, '#cfe3ee') + circle(x, y, r - 4.6, dark, color) + circle(x, y, 2.1, shine)
  }
  return path('M7 32v-9l14-8h21l15 6v11l-14 6H17Z', ink, dark) +
    cog(24,24,a,steel) + cog(43,22,b,accent)
}
function tire(option) {
  const tread = {
    grip: 'M17 13l9 4m-12 1 10 5m-12 0 11 5m-11 0 10 5m-7 1 9 4',
    drift: 'M18 12l7 4m-11 3 9 3m-10 4 9 1m-8 6 10-1m-6 6 8-2',
    touring: 'm17 13 5 3 4-1m-13 4 6 3 5-1m-12 4 6 3 5-1m-10 4 5 3 5-1m-6 4 4 2 5-1',
    progressive: 'm18 12 8 4m-11 1 9 4m-11 1 10 5m-11 0 11 5m-7 0 9 5m-6 0 8 3',
  }
  const band = {grip:'#88d4fa', drift:'#ffb66e', touring:'#b2d387', progressive:'#72dfc4'}[option] ?? steel
  return path('M26 7h12l6 31-15 5a17 18 0 0 1-3-36Z', ink, steel) +
    line(tread[option] ?? tread.grip, steel, 1.2) + ellipse(39, 24, 14, 18, '#2c424f', steel) +
    ellipse(40, 24, 7, 10, '#101b2b', '#728b9d') + line('M45 10a12 16 0 0 1 2 25', band, 2.2)
}
function chassis(option) {
  const color = {grip:'#6dcaff', drift:'#f6ae6a', balanced:'#87d9a8', lightweight:'#b3b5f3'}[option] ?? steel
  if (option === 'lightweight') return path('M7 25 15 17 46 8l11 10-6 10-31 12Z', dark, shine) +
    path('M16 24l13-4-6 11Z', ink, steel) + path('M32 18l14-5-5 11Z', ink, steel) +
    line('M14 32l35-12M21 36l22-21', color, 1.8) + circle(14,25,1.5,shine) + circle(50,17,1.5,shine)
  return path('M11 31l-5 6 4 4 7-5 30-19 7-2 4-5-4-4-7 4Z', steel, shine) +
    path('M14 30l21-14 6 7-21 14Z', dark, steel) +
    line('M15 30q-5-6 6-4l-2-4 7 2-2-6 8 3-3-7 9 3 2 4-4 6-6-2 2 6-8-3 1 7-8-3', color, 2.3)
}
function exhaust(option) {
  const colors = {street:'#84b1d1', race:'#ed9972', quiet:'#91cbd1', resonant:'#c6a3f1', deep:'#8d9edb'}
  const c = colors[option] ?? steel
  const long = option === 'quiet' || option === 'deep', x = long ? 19 : 25
  return path('M4 33h11l7-5 3 4-8 7H4Z', dark, steel) +
    path(`M${x} 19 42 12l9 6 1 10-9 4-${42-x} 6-6-6v-9Z`, dark, steel) +
    path(`M${x} 19 42 12l9 6-10 4-${40-x} 8-6-6Z`, c, shine) +
    path('M46 17l9-6 7 3-1 5-12 6Z', steel, shine) + ellipse(59,15,3.4,3.8,ink,steel) +
    (option === 'quiet' ? line('m24 23 11-4m-9 8 12-4', shine, 1.5)
      : option === 'resonant' ? line('m27 21 2 8m3-10 2 8m3-10 2 8', shine, 1.5)
      : option === 'deep' ? line('m25 24 14-5m-13 10 14-5', '#242f56', 1.5)
      : line('m28 25 13-5', shine, 1.5))
}

const draw = { paint, wheels: wheel, body, tip, engine, gears, tires: tire, chassis, exhaust }

export function productArt({ slot, option }) {
  const detail = Object.hasOwn(draw, slot) ? draw[slot](option) : path('M32 9 48 24 32 39 16 24Z', steel)
  return `<svg viewBox="0 0 64 48" focusable="false" aria-hidden="true" stroke-width="1" stroke-linecap="round" stroke-linejoin="round">
    <ellipse cx="32" cy="40" rx="24" ry="3.6" fill="#050e1b" opacity=".6"/>${detail}
  </svg>`
}
