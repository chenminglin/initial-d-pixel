import {
  canvas,
  clamp,
  cos,
  sin,
  round,
  min,
  max,
  abs,
  rect,
  line,
  poly,
  disc,
  pine,
  forest,
  random,
  glow,
} from './draw.js'

// A low-angle camera at the starting grid. Cache the landscape at art resolution.
export function grid(art, w, h) {
  const c = canvas(w, h),
    rand = random(673),
    cx = w / 2,
    s = min(1.23, w / (w < 300 ? 322 : 387)),
    narrow = w < 340
  const moonX = round(cx + w * 0.329),
    moonY = narrow ? 38 : 65
  const stars = [],
    lights = [],
    lamps = [],
    cars = []
  const sky = c.createLinearGradient(0, 0, 0, 185)
  ;['#03091e', '#111e52', '#243d91', '#4168be', '#b887bd'].forEach((col, i) =>
    sky.addColorStop(i / 4, col),
  )
  rect(c, sky, 0, 0, w, h)
  for (let i = 0; i < w * 0.61; i++) {
    const x = rand() * w,
      y = rand() * 140
    rect(c, rand() > 0.6 ? '#a4c8ff' : '#576fac', x, y)
    if (rand() > 0.91) stars.push([x, y])
  }
  const mr = round(min(18, w * 0.047))
  glow(c, moonX, moonY, mr * 4, '52,110,201', 0.72)
  disc(c, '#9ecfff', moonX, moonY, mr + 1)
  disc(c, '#fffcea', moonX, moonY, mr)
  for (let i = 0; i < 19; i++) {
    let x = rand() * 1.5 - 0.75,
      y = rand() * 1.5 - 0.75
    if (x * x + y * y < 0.72)
      rect(c, '#e0edff', moonX + x * mr, moonY + y * mr, rand() * mr * 0.5 + 1, 1 + rand() * 2)
  }
  // Stepped banks of cloud with cool highlights.
  for (let i = 0; i < w / 15; i++) {
    const x = rand() * w,
      y = 70 + rand() * 78
    for (let j = 0; j < 10; j++) {
      const dx = rand() * 64 - 32
      const b = y + abs(dx) * 0.21 + rand() * 4
      rect(c, '#6a8cd5', x + dx, b, rand() * 25, 1)
      rect(c, '#4058a7', x + dx, b + 1, rand() * 42, 2 + rand() * 3)
    }
  }
  for (let k = 0; k < 4; k++) {
    let a = 0
    for (let x = 0; x < w; x++) {
      a = a * 0.88 + rand() * 2.5 - 1.25
      const dx = (x - cx) / w
      const y = round(
        138 +
          k * 13 -
          abs(dx) * 65 +
          a +
          9 * sin(x * 0.044 + k * 7) +
          5 * cos(x * 0.078 + k) +
          6 * sin(x * 0.023 - k * 6.7),
      )
      rect(c, ['#2b4484', '#1d346b', '#142852', '#0b1939'][k], x, y, 1, 200 - y)
      if (rand() > 0.5) rect(c, ['#4965a4', '#2d4582', '#254074', '#10224b'][k], x, y, 1, rand() * 5)
    }
  }
  // Lights in the valley
  for (let j = 0; j < w / 14; j++) {
    const x = cx + (rand() - 0.5) * w * 0.93,
      y = 150 + rand() * 34
    for (let i = 0; i < 46; i++) {
      const X = x + (rand() - 0.5) * 47,
        Y = y + rand() * 7
      rect(c, ['#eaa36a', '#ffe7a7', '#76bdfa', '#f07257', '#c19989'][i % 5], X, Y, rand() * 1.6 + 0.35)
      if (i % 21 === 0) lights.push([X, Y])
    }
    glow(c, x, y + 3, 26, '255,120,54', 0.17, 0.39)
  }
  for (let i = 0; i < w * 0.39; i++) {
    const x = rand() * w,
      d = abs(x - cx) / w
    pine(c, x, 191, 7 + d * d * 110 + rand() * 15, ['#06132c', '#0a1b38', '#132844', '#184164'], rand)
  }
  for (let i = 0; i < 48; i++) {
    const dir = i % 2 ? 1 : -1,
      d = 0.31 + rand() * 0.25
    pine(c, cx + dir * w * d, 195, 20 + (d - 0.3) * rand() * 480, forest, rand)
  }
  // Tarmac with a right-hand bend disappearing between the pines.
  const asphalt = c.createLinearGradient(0, 179, 0, 360)
  ;['#445070', '#28324e', '#161e37', '#080d21', '#040818'].forEach((col, i) =>
    asphalt.addColorStop(i / 4, col),
  )
  rect(c, asphalt, 0, 179, w, h - 179)
  const bend = (y) => cx + w * 0.14 - (y - 179) * 2.5
  for (let y = 179; y < h; y++) {
    const t = (y - 179) / 180
    for (let i = 0; i < w * 0.09; i++) {
      rect(c, rand() > 0.5 ? '#6f8ac523' : '#03051944', rand() * w, y, rand() * 6 * t + 1)
    }
    for (const side of [-1, 1]) {
      let x = bend(y) + side * (w * 0.13 + (y - 179) * 4.5)
      rect(c, '#acb9d4', x, y, 2 + t * 23)
    }
    const x = bend(y) - 0.006 * (y - 179) ** 2
    for (let j = 0; j < 2; j++) rect(c, '#d59635', x + j * (4 + 25 * t), y, 1 + 12 * t)
  }
  for (let i = 0; i < 45; i++) {
    let x = rand() * w,
      y = 193 + rand() * 158
    line(c, '#070c203d', x, y, x - 28 - rand() * 39, y + 19, 1)
  }
  // Barriers, reflectors and chevrons
  for (let side of [-1, 1]) {
    const far = cx + w * 0.14 + side * w * 0.13,
      near = side < 0 ? -20 : w + 20
    const end = side < 0 ? 218 : 243
    for (let x = round(far); x >= 0 && x < w; x += side) {
      const depth = round(((x - far) / (near - far)) * (end - 179))
      rect(c, '#071530', x, 179, 1, depth)
      for (let j = 0; j < depth * 0.34; j++)
        rect(c, rand() < 0.5 ? '#173345' : '#0d233d', x, 179 + rand() * depth)
    }
    const rail = (t, dh) => [far + (near - far) * t, 179 + t * (end - 179) - dh * (0.32 + t)]
    for (let t = 0; t <= 1; t += 0.08) {
      const [x, y] = rail(t, 0)
      rect(c, '#070d20', x, y - 11 * (t + 0.4), 1 + t * 4, 12 * (t + 0.4))
      rect(c, '#9698b2', x, y - 11 * (t + 0.4), 1, 12 * (t + 0.4))
    }
    for (const [z, col] of [
      [12, '#10172a'],
      [11, '#b5d0ea'],
      [10, '#8092b3'],
      [8, '#38486a'],
      [6, '#121f41'],
      [5, '#657798'],
      [4, '#0e1329'],
    ]) {
      const [x, y] = rail(0, z),
        [X, Y] = rail(1, z)
      line(c, col, x, y, X, Y, z === 11 ? 1 : 3)
    }
    for (let t = 0.04; t < 1; t += 0.16) {
      const [x, y] = rail(t, 14)
      rect(c, '#f65529', x, y, 1 + t * 3, 2 + t)
      rect(c, '#ffec9c', x, y, 2 * t + 1)
      glow(c, x, y, 6, '255,54,9', 0.65)
    }
    if (side > 0) {
      for (let i = 0; i < 3; i++) {
        const [x, y] = rail(0.24 + i * 0.23, 22),
          r = 3 + i * 2
        rect(c, '#0a1023', x - 1, y, 2, 16)
        rect(c, '#0c1424', x - r - 1, y - r - 1, 2 * r + 3, 2 * r + 3)
        rect(c, '#ffb32a', x - r, y - r, 2 * r + 1, 2 * r + 1)
        for (let j = -r; j <= r; j++) rect(c, '#341829', x - r + abs(j), y + j, r)
      }
    }
  }
  // Telephone lines and amber pools of sodium light.
  function lamp(x, y, k, side) {
    const a = x + side * 30 * k,
      b = y - 91 * k
    rect(c, '#060c20', x - 2 * k, b + 11 * k, 4 * k, y - b - 11 * k)
    rect(c, '#8b6664', x + side * k, b + 11 * k, 1, y - b - 11 * k)
    line(c, '#080d22', x - k, b + 12 * k, a - side * 8 * k, b, round(k * 3))
    rect(c, '#0b0e21', a - 9 * k, b, 18 * k, 4 * k)
    rect(c, '#ffa43d', a - 7 * k, b + 3 * k, 14 * k, 3 * k)
    rect(c, '#fff7c9', a - 6 * k, b + 3 * k, 12 * k, 2 * k)
    lamps.push([a, b + 4 * k, k])
    glow(c, a, b + 4 * k, 46 * k, '255,128,34', 0.85)
    glow(c, a, y + 6 * k, 78 * k, '255,145,46', 0.49, 0.23)
  }
  const pole = cx - w * 0.386
  for (let i = 0; i < 3; i++) {
    const y = (narrow ? 117 : 74) + i * 6
    for (let x = 0; x < w * 0.38; x++) {
      const t = (x - pole) / (w * 0.38 - pole)
      rect(c, '#060b2088', x, y + t * ((narrow ? 32 : 75) - i * 4) + 17 * t * (1 - t), 1, 2)
    }
  }
  for (let i = 0; i < 2; i++) rect(c, '#0a1021', pole - 11, (narrow ? 122 : 79) + i * 9, 24, 3)
  lamp(pole, 207, narrow ? 0.99 : 1.43, 1)
  lamp(cx - w * 0.19, 190, 0.61, 1)
  lamp(cx + w * 0.386, 214, 0.91, -1)
  lamp(cx + w * 0.243, 185, 0.42, -1)
  function car(name, x, y, k, a) {
    const t = sin(a),
      u = cos(a)
    function anchor(X, Y, z = 0) {
      return [x + (X * u - Y * t) * k, y + ((X * t + Y * u) * 0.285 - z * 0.96) * k]
    }
    poly(c, '#050719ed', ...anchor(-73, -33), ...anchor(71, -32), ...anchor(72, 31), ...anchor(-73, 32))
    for (let side of [-1, 1]) {
      const [bx, by] = anchor(62, side * 18, 8)
      glow(c, bx + 18 * k, by - 6 * k, 49 * k, '162,208,255', 0.38, 0.26)
      poly(c, '#caf0ff20', bx, by, bx + k * 60, by - k * 25, bx + k * 88, by - k * 15)
      const [lx, ly] = anchor(-68, side * 15, 0)
      glow(c, lx - 10 * k, ly + 1 * k, 25 * k, '255,12,21', 0.55, 0.32)
      for (let i = 0; i < 28; i++)
        rect(c, '#ff30382e', lx - (rand() * 21 + 6) * k, ly + rand() * 6 * k, rand() * 7)
    }
    c.drawImage(
      art[name + '-grid'],
      round(x - 82 * k),
      round(y - 93 * k),
      round(164 * k),
      round(172 * k),
    )
    for (let side of [-1, 1]) {
      const [tx, ty] = anchor(-67, side * 16, 18)
      glow(c, tx, ty, k * 16, '255,20,21', 0.61)
      rect(c, '#ffefb2', tx - 2 * k, ty, 4 * k)
    }
    cars.push([...anchor(-68, -15, 4), k])
  }
  car('sun', cx + min(w * 0.202, 111), narrow ? 211 : 215, s * 0.89, -0.81)
  car('snow', cx - min(w * 0.165, 92), narrow ? 251 : 249, s * 1.21, -0.62)
  return (out, time) => {
    out.drawImage(c.canvas, 0, 0)
    stars.forEach(([x, y], i) => {
      if (sin(i + time * 2) > 0.47) {
        rect(out, '#a6deff', x - 1, y, 3)
        rect(out, '#d9ffff', x, y - 1, 1, 3)
      }
    })
    lights.forEach(([x, y], i) => {
      if (sin(time * 1.8 + i) > 0.6) rect(out, '#fff5be', x, y)
    })
    lamps.forEach(([x, y, k], i) =>
      glow(out, x, y, k * 18, '255,194,79', 0.69 + 0.09 * cos(time * 5 + i)),
    )
    cars.forEach(([x, y, k]) => {
      for (let i = 0; i < 6; i++) {
        let t = (time * 0.64 + i * 0.166) % 1
        out.globalAlpha = (1 - t) * 0.24
        rect(out, '#a2b4de', x - k * t * 32, y - t * 8 + sin(t * 10 + i) * 2, 2 + t * 7, 1 + t * 3)
      }
    })
    out.globalAlpha = 1
  }
}
