import { Car } from './cars.js'
import { DEFAULT_VEHICLE, VEHICLES, rivalVehicleFor } from './vehicles.js'
import { DEFAULT_COURSE, jumpHeight } from './course.js'
import { scenery, terrain, pads, routeMap, courseLook } from './scenery.js'
import {
  canvas,
  max,
  min,
  round,
  floor,
  sin,
  cos,
  PI,
  abs,
  clamp,
  random,
  rect,
  poly,
  disc,
  line,
  glow,
  pine,
  forest,
} from './draw.js'
const treeSet = [
  forest,
  ['#050b20', '#0a1836', '#0f2e4b', '#214067'],
  ['#060e25', '#0b2532', '#104151', '#266475'],
]
function trees(palettes = treeSet) {
  return Array.from({ length: 9 }, (_, i) => {
    const c = canvas(56, 104),
      rng = random(153 + i)
    pine(c, 28, 100, 96, palettes[i % 3], rng)
    return c.canvas
  })
}
function place(p, dx, dy = 0) {
  return { h: p.h, x: p.x + dx * cos(p.h) - dy * sin(p.h), y: p.y + dx * sin(p.h) + dy * cos(p.h) }
}
function pose(car, course) {
  const { road, laneAt } = course
  const p = road(car.s, laneAt(car.s, car.lane))
  p.h += car.slip
  return p
}
function pool(r, g, b) {
  const c = canvas(128, 128)
  glow(c, 64, 64, 64, [r, g, b].join(','))
  return c.canvas
}
export class World {
  constructor(art, course = DEFAULT_COURSE) {
    this.carArt = art
    this.garageModels = new Map()
    this.setVehicle(DEFAULT_VEHICLE.id)
    this.glows = [pool(255, 146, 34), pool(255, 14, 40), pool(156, 212, 255), pool(158, 52, 255), pool(70, 180, 255)]
    this.low = false
    this.reset()
    this.setCourse(course)
  }
  setCourse(course) {
    if (this.course === course) return
    this.course = course
    this.look = courseLook(course.id)
    this.trees = trees(this.look.trees)
    this.scenery = scenery(this.look)
    const { road, separation, zone, bends, laneAt, finish } = course
    // Place scenery at fixed track coordinates so it stays attached during yaw.
    this.rows = []
    const rand = random(this.look.seed)
    for (let s = -160; s < finish + 164; s += 2) {
      const center = { ...road(s), spread: separation(s) },
        kind = zone(s).type,
        b = bends.find((t) => s >= t.start && s <= t.end)
      const props = [],
        marks = []
      for (let i = 0; i < 7; i++) marks.push(place(center, rand() * 2, laneAt(s, rand() * 12 - 6)))
      for (const side of [-1, 1]) {
        const inside = kind === 'tunnel'
        if (!inside) {
          if (kind === 'town' && s % 10 === 0)
            props.push({
              ...place(center, 0, side * 14),
              type: 'town',
              idx: Math.abs(s / 10) % 2,
              size: 11,
            })
          if (kind === 'forest' || kind === 'maple')
            for (let i = 0; i < 6; i++) {
              const d = 8 + center.spread + rand() * (i < 2 ? 5 : 38)
              props.push({
                ...place(center, rand() * 2, d * side),
                type: kind === 'maple' && i % 2 === 0 ? 'maple' : 'pine',
                idx: floor(rand() * 9),
                size: 5 + rand() * 6,
              })
            }
          if (course.id === 'myogi' && (kind === 'cliff' || kind === 'forest') && s % 22 === 0)
            props.push({ ...place(center, 0, side * (15 + rand() * 18 + center.spread)),
              type: 'rock', idx: floor(rand() * 3), size: 7 + rand() * 7 })
          if ((s + side * 14) % 56 === 0)
            props.push({ ...place(center, 0, side * (7.2 + center.spread)), type: 'lamp', side })
          if (b && side === -b.dir && s % 8 === 0)
            props.push({ ...place(center, 0, side * (6.9 + center.spread)), type: 'sign', side })
        } else if (s % 8 === 0)
          props.push({ ...place(center, 0, side * 6.6), type: 'lamp', side, inside })
      }
      this.rows.push({ s, center, marks, props, kind, inside: kind === 'tunnel' })
    }
  }
  modelFor(id, visual) {
    const key = VEHICLES.some((car) => car.id === id) ? id : DEFAULT_VEHICLE.id
    if (visual) {
      const parts = [visual.paint, visual.wheels, visual.body, visual.tip, visual.decal, visual.lights]
      if (parts.some(part => part && part !== 'stock')) {
        // Keep just one tuned preview. Active races hold their own reference.
        const signature = JSON.stringify([key, ...parts])
        if (this.tuned?.signature !== signature)
          this.tuned = { signature, model: new Car(this.carArt, 'vehicle-' + key, 'snow', visual) }
        return this.tuned.model
      }
    }
    if (!this.garageModels.has(key)) {
      this.garageModels.set(key, new Car(this.carArt, 'vehicle-' + key, 'snow'))
    }
    return this.garageModels.get(key)
  }
  setVehicle(id, rivalId, visual) {
    const opponents = Array.isArray(rivalId) ? rivalId : [rivalVehicleFor(id, rivalId).id]
    this.models = [this.modelFor(id, visual), ...opponents.map((key) => this.modelFor(key))]
  }
  previewVehicle(id, angle, visual) {
    return this.modelFor(id, visual).render(angle, 0, 0, 0)
  }
  reset() {
    this.skids = []
    this.smoke = []
    this.tail = []
    this.lastEmit = -1
  }
  draw(c, race) {
    this.setCourse(race.course || DEFAULT_COURSE)
    const { road, sweep, separation, zone, finish } = this.course
    const look = this.look
    const glows = this.glows,
      { player, bot, time } = race,
      s = player.s
    const opponents = race.bots || [bot]
    const lead = opponents.reduce((front, car) => car.s > front.s ? car : front, bot)
    const origin = road(s),
      front = road(s + 26),
      behind = road(s - 9)
    const view = race.view || 1
    // Look through the bend without rotating every steering correction out of view.
    const trackHeading = origin.h * 0.48 + front.h * 0.36 + behind.h * 0.16
    const heading = trackHeading - 0.69 * sweep(s) + (view < 0 ? PI : 0)
    const jet = max(clamp(player.pad * 3), clamp(race.nitro * 3), clamp(race.boost * 3) * 0.73)
    const speed = clamp((player.speed - 32) / 32)
    const shock = clamp((race.impact - 0.43) / 0.21)
    const ca = cos(heading),
      sa = sin(heading)
    const w = c.canvas.width,
      h = c.canvas.height
    const bend = clamp(abs(front.h - behind.h) * 0.9)
    const diverge = max(separation(s), separation(s + 14) * 0.68, separation(s - 14) * 0.68)
    const zoom =
      min(w / (21.8 + diverge * 1.85), h / 35) * (1 - bend * 0.32 - speed * 0.09 - abs(sweep(s)) * 0.12)
    // When leading, leave space for the trailing car above the thumb prompt.
    const cx = w / 2 - view * player.lane * zoom * 0.18 + sin(time * 104) * shock * 3,
      cy =
        h * (view < 0 ? 0.34 + 0.065 * clamp((s - lead.s) / 9) : 0.615 - 0.09 * clamp((s - lead.s) / 9)) +
        cos(time * 71) * shock * 2
    function screen(p, z = 0) {
      const x = p.x - origin.x,
        y = p.y - origin.y
      return [cx + (y * ca - x * sa) * zoom, cy - ((x * ca + y * sa) * 0.7 + z * 0.714) * zoom]
    }
    function lamp(x, y, k, type, a, squash = 1) {
      c.globalCompositeOperation = 'lighter'
      c.globalAlpha = a
      c.drawImage(glows[type], round(x - k), round(y - k * squash), round(k * 2), round(2 * k * squash))
      c.globalAlpha = 1
      c.globalCompositeOperation = 'source-over'
    }
    const dark = zone(s).type === 'tunnel'
    rect(c, dark ? look.tunnel : look.ground, 0, 0, w, h)
    const objects = [],
      poles = [],
      rows = []
    const base = 80 + floor(s / 2)
    for (let j = base - 38; j <= base + 48; j++) {
      const row = this.rows[j]
      const [x, y] = screen(row.center)
      if (abs(y - cy) > h * 1.26 || abs(x - cx) > w * 0.65 + zoom * 42) continue
      rows.push(row)
      for (const obj of row.props) {
        const [u, v] = screen(obj)
        if (u < -36 || u > w + 36 || v < -12 || v > h + zoom * 10) continue
        if (obj.type === 'pine' || obj.type === 'maple' || obj.type === 'town' || obj.type === 'rock') {
          if (this.low && obj.idx % 2) continue
          objects.push({ obj, x: u, y: v })
        } else poles.push({ obj, x: u, y: v })
      }
    }
    terrain(c, rows, screen, place, time, zoom, this.course, look)
    objects.sort((a, b) => a.y - b.y)
    for (const { obj, x, y } of objects) {
      const size = obj.size * zoom
      rect(c, '#061724', x - size * 0.18, y - 2, size * 0.36, 4)
      const assets = this.scenery[obj.type] || this.trees
      const breadth = obj.type === 'pine' ? 0.56 : 0.83
      c.drawImage(
        assets[obj.idx % assets.length],
        round(x - size * breadth * 0.5),
        round(y - size),
        round(size * breadth),
        round(size),
      )
    }
    for (const row of rows) {
      if (row.center.spread < 1.65 || row.s % 6 !== 0 || row.kind === 'lake') continue
      const [x, y] = screen(row.center)
      if (y < -25 || y > h + 60) continue
      const size = row.center.spread * zoom * 1.37
      c.drawImage(
        this.scenery.maple[Math.abs(row.s / 6) % 3],
        round(x - size * 0.4),
        round(y - size * 0.9),
        round(size * 0.8),
        round(size),
      )
    }
    // Overlapping segments hide antialiased cracks between road quads.
    function strip(a, b, d1, d2, col) {
      if (a.spread || b.spread) {
        if (d1 < 0 && d2 > 0) {
          strip(a, b, d1, 0, col)
          strip(a, b, 0, d2, col)
          return
        }
        const dir = d1 + d2 < 0 ? -1 : 1
        a = place(a, 0, dir * a.spread)
        b = place(b, 0, dir * b.spread)
      }
      const p = place(a, -0.13, d1),
        q = place(b, 0.13, d1),
        r = place(b, 0.13, d2),
        t = place(a, -0.13, d2)
      poly(c, col, ...screen(p), ...screen(q), ...screen(r), ...screen(t))
    }
    const visible = []
    for (const row of rows) {
      const a = row.center,
        [x, y] = screen(a)
      if (x < -zoom * 9 || x > w + zoom * 9 || y < -zoom * 9 || y > h + zoom * 9) continue
      const b = this.rows[(row.s + 160) / 2 + 1].center
      visible.push({ row, a, b })
      strip(a, b, -7.3, 7.3, row.inside ? '#1f2534' : row.kind === 'lake' ? '#27758a' : look.shoulder)
    }
    for (const { row, a, b } of visible) {
      strip(a, b, -6.3, 6.3, look.asphalt[row.kind] || look.asphalt.forest)
      for (const p of row.marks) {
        const [x, y] = screen(p)
        rect(c, '#111b305e', x, y, 2, 1)
      }
      strip(a, b, -0.11, 0.11, look.stripe)
      for (const side of [-1, 1]) {
        strip(a, b, side * 5.78, side * 5.94, '#a5b2bd')
        if (a.spread > 0.05 || b.spread > 0.05)
          strip(a, b, side * 0.02, side * 0.45, row.s % 4 ? '#f56230' : '#ffd17c')
        if (row.kind === 'lake' || row.kind === 'tunnel')
          strip(
            a,
            b,
            side * 6.05,
            side * 6.24,
            row.kind === 'lake' ? '#65dcf9' : row.s % 8 < 4 ? '#f469dd' : '#6b70ff',
          )
        if (row.kind === 'cliff' && row.s % 4 === 0) strip(a, b, side * 5.96, side * 6.5, look.cliffMarker)
        if (row.s === -8 || row.s === -6 || row.s === -4) {
          for (const k of [-1, 1])
            strip(a, b, side * 2.85 + k * 1.52, side * 2.85 + k * 1.52 + 0.12, '#d2d8e3')
        }
        if (row.s % 8 === 0) strip(a, b, side * 5.28, side * 5.5, '#607186')
      }
      if ((row.s <= finish && row.s + 2 > finish) || row.s === 0) {
        for (let j = -8; j < 8; j++)
          for (let k = 0; k < 2; k++) {
            strip(
              place(a, k * 0.75),
              place(a, (k + 1) * 0.75),
              j * 0.75,
              j * 0.75 + 0.75,
              (j + k) % 2 ? '#cbd4da' : '#161e31',
            )
          }
      }
    }
    for (const { row, a, b } of visible) {
      for (const side of [-1, 1]) {
        const l = place(a, 0, side * (6.59 + a.spread)),
          r = place(b, 0, side * (6.59 + b.spread))
        const H = row.inside ? 3.2 : 0.82
        poly(
          c,
          row.inside ? '#364053' : '#0d182e',
          ...screen(l),
          ...screen(l, H),
          ...screen(r, H),
          ...screen(r),
        )
        line(c, row.inside ? '#151b32' : '#7c92b1', ...screen(l, H), ...screen(r, H), 2)
        line(c, row.inside ? '#c67938' : '#37486b', ...screen(l, H * 0.61), ...screen(r, H * 0.61), 2)
        if (row.s % 4 === 0) {
          const [x, y] = screen(l, H)
          rect(c, '#c6d7e9', x - 2, y - 2, 4, 4)
          rect(c, '#ff6735', x - 1, y - 1, 2, 2)
        }
      }
    }
    pads(c, s, screen, strip, time, this.course)
    for (const { x, y, obj } of poles) {
      if (obj.type === 'lamp') {
        const z = (obj.inside ? 2.4 : 4) * zoom
        const u = x - obj.side * zoom * 0.88,
          v = y - z
        lamp(x, y, zoom * 9, obj.inside ? 2 : 0, 0.52, 0.69)
        rect(c, '#060f22', x - 2, v, 4, z)
        rect(c, '#637092', x - 1, v, 1, z)
        line(c, '#162441', x, v, u, v, 3)
        rect(c, obj.inside ? '#76efff' : '#ffbe63', u - 5, v - 2, 10, 5)
        rect(c, '#fffde9', u - 4, v - 1, 8, 3)
        lamp(u, v, zoom * 2.3, 0, 0.88)
      } else {
        const r = max(4, round(0.59 * zoom))
        rect(c, '#182038', x - 1, y - r * 3, 3, r * 3)
        rect(c, '#080f20', x - r - 1, y - r * 3 - 1, 2 * r + 3, 2 * r + 3)
        rect(c, '#ff9c22', x - r, y - r * 3, 2 * r + 1, 2 * r + 1)
        for (let j = -r; j <= r; j++)
          rect(
            c,
            '#151831',
            x + (abs(j) - r * 0.5) * obj.side * view - r * 0.36,
            y - r * 2 + j,
            r * 0.72,
          )
      }
    }
    const vehicles = [player, ...opponents].map((car, i) => ({ car, i, p: pose(car, this.course) }))
    if (time - this.lastEmit > 0.029) {
      this.lastEmit = time
      for (const { car, p, i } of vehicles) {
        const drifting = i ? car.drifting : abs(car.slip) > 0.2
        for (const side of [-1, 1]) {
          const pos = place(p, -1.42, side * 0.82)
          if (!car.flight && drifting) {
            const trail = i ? { ...pos, h: p.h - car.slip } : pos
            this.skids.push({ pos, end: place(trail, -car.speed * 0.038), t: time })
            if (!this.low || side === 1) this.smoke.push({ pos, t: time, side, rival: !!i })
          }
          if (car.speed > 2)
            this.tail.push({ pos: place(p, -2.14, side * 0.51), z: jumpHeight(car), t: time })
        }
      }
      this.skids = this.skids.filter((a) => time - a.t < 2.5)
      this.tail = this.tail.filter((a) => time - a.t < 0.26)
      this.smoke = this.smoke.filter((a) => time - a.t < 0.86)
    }
    for (const a of this.skids)
      line(c, '#13192a', ...screen(a.pos), ...screen(a.end), max(1, round(zoom * 0.19)))
    for (const a of this.tail)
      lamp(...screen(a.pos, 0.58 + a.z), zoom * 0.51, 1, 0.56 * clamp(1 - (time - a.t) / 0.26))
    vehicles.sort((a, b) => screen(a.p)[1] - screen(b.p)[1])
    for (const { car, i, p } of vehicles) {
      const lift = jumpHeight(car)
      const [x, y] = screen(p, lift)
      if (x < -50 || x > w + 50 || y < -60 || y > h + 60) continue
      const lights = this.models[i].lights
      const beam = lights === 'warm' ? '#ffba5521' : lights === 'ice' ? '#67d9ff21' : '#e2f6ff21'
      const yaw = p.h - heading - PI / 2,
        size = zoom * (5.45 + lift * 0.27)
      for (const side of [-1, 1]) {
        const start = place(p, 1.93, side * 0.63)
        poly(
          c,
          beam,
          ...screen(start),
          ...screen(place(start, 10, -2)),
          ...screen(place(start, 10, 2)),
        )
        lamp(...screen(place(start, 3)), zoom * 5, lights === 'warm' ? 0 : lights === 'ice' ? 4 : 2, 0.35, 0.8)
      }
      poly(
        c,
        lift ? '#050b1c77' : '#060a18',
        ...screen(place(p, -2.36, -1)),
        ...screen(place(p, -2.36, 1.1)),
        ...screen(place(p, 2.25, 1.1)),
        ...screen(place(p, 2.25, -1)),
      )
      if (lights === 'neon' && !lift)
        for (const side of [-1, 1])
          lamp(...screen(place(p, 0, side * .95)), zoom * 2.45, 3, .65, .7)
      const thrust = i ? clamp(car.pad * 3) : jet
      if (thrust > 0) {
        const flame = (!i && race.nitro > 0 ? 4.6 : 2.7) * thrust * (1 + 0.15 * sin(time * 54))
        for (const side of [-1, 1]) {
          const nozzle = place(p, -2.04, 0.58 * side)
          for (const [length, width, color] of [
            [1, 0.36, '#168bff'],
            [0.74, 0.27, '#21ebff'],
            [0.49, 0.17, '#edffff'],
          ]) {
            poly(
              c,
              color,
              ...screen(place(nozzle, 0, width), lift + 0.28),
              ...screen(place(nozzle, -flame * length, 0), lift + 0.27),
              ...screen(place(nozzle, 0, -width), lift + 0.28),
            )
          }
          lamp(...screen(place(nozzle, -0.45), lift + 0.26), zoom * 1.65, 2, 0.86)
        }
      }
      const body = this.models[i].render(yaw, car.slip, car.s, max(0, 1 - abs((car.s % 28) - 14) / 10))
      c.drawImage(body, round(x - size * 0.49), round(y - size * 0.55), round(size), round(size))
      for (const side of [-1, 1]) {
        const [tx, ty] = screen(place(p, -2.14, 0.54 * side), 0.58 + lift)
        const braking = i && car.braking
        lamp(tx, ty, zoom * (braking ? 1.42 : 0.82), 1, braking ? 1.0 : 0.72)
        rect(c, braking ? '#ff6a61' : lights === 'redtail' ? '#ff1845' : '#ff957b',
          tx - 1, ty, 3, braking || lights === 'redtail' ? 2 : 1)
      }
      if (!i && shock > 0) {
        const side = Math.sign(car.lane)
        for (let j = 0; j < 11; j++) {
          const spark = place(p, -(1 - shock) * (2 + j * 0.38), side * (1 + sin(j) * 0.7))
          line(
            c,
            j % 2 ? '#fffcb3' : '#ff8a18',
            ...screen(spark, 0.5),
            ...screen(place(spark, -0.75), 0.6 + sin(j) * 0.4),
          )
        }
      }
    }
    for (const particle of this.smoke) {
      const a = clamp((time - particle.t) / 0.86),
        [x, y] = screen(particle.pos, a * 0.87)
      c.globalAlpha = (1 - a) * (particle.rival ? 0.47 : 0.37)
      disc(c, '#daeaf9', x + a * particle.side * 5, y, round(zoom * (0.24 + a * 0.78)))
    }
    // Speed streaks leave a clear central corridor for reading the road.
    const rush = clamp(speed * 0.5 + jet * 0.66)
    if (rush > 0) {
      for (let j = 0; j < (this.low ? 18 : 38); j++) {
        const x = w * (j % 2 ? 1 : -1) * (0.325 + 0.17 * abs(sin(j * 17)))
        const f = (time * (1.24 + (j % 5) * 0.17) + j * 0.317) % 1
        const y = h * (view < 0 ? 1 - f : f)
        c.globalAlpha = rush * (0.24 + 0.28 * abs(sin(j)))
        line(
          c,
          jet ? '#93eaff' : '#acbfe5',
          w / 2 + x,
          y,
          w / 2 + x + x * 0.027 * jet,
          y + view * (10 + 40 * rush) * (1 + (j % 3) * 0.2),
        )
      }
    }
    c.globalAlpha = 1
    routeMap(c, s, heading, view, w, h, player.lane, this.course)
  }
}
