import { clamp, mix, sin, min, max, abs, floor } from './draw.js'
import { DEFAULT_COURSE } from './course.js'
import { vehicleById } from './vehicles.js'
export { FINISH, bends, road } from './course.js'
export const DT = 1 / 120
function curve(s, bends) {
  for (const b of bends) {
    if (s < b.start - 35) break
    if (s < b.end + 13) return b
  }
}
function weight(s, b) {
  return b ? min(clamp((s - b.start + 35) / 42), clamp((b.end + 13 - s) / 20)) : 0
}
// Player-only accessibility assist. The rival's pace is independent of the player.
function draft(gap, s, finish) {
  return clamp((gap - 4) / 10) * clamp((finish - s - 125) / 90)
}
// Keep the existing player assist; a rival can only boost from a real track pickup.
function chase(car, gap, finish) {
  car.cooldown = max(0, car.cooldown - DT)
  if (gap > 22 && !car.cooldown && car.s < finish - 245) {
    car.pad = 1.35
    car.cooldown = 5
  }
}
function pickups(car, features, smoothBoost = false) {
  car.pad = max(0, car.pad - DT)
  car.flight = max(0, car.flight - DT)
  while (car.cursor < features.length && car.s >= features[car.cursor].s) {
    const f = features[car.cursor++]
    if (car.flight > 0 || (f.side && abs(car.lane - 3 * f.side) > 2.35)) continue
    if (f.kind === 'jump') car.flight = 0.94
    if (f.kind === 'turbo') {
      car.pad = 1.05
      if (!smoothBoost) car.speed = max(58, car.speed)
    }
    return f.kind
  }
}
// FD3S is the original pace. Compress differences for a competitive field;
// the profile is fixed at the grid and never depends on the player's progress.
const rivalBase = vehicleById('fd3s').physics
const opponentPace = Object.freeze({
  easy: Object.freeze({ cruise: 0.90, acceleration: 0.86, brakingZone: 1.15, cornerLoss: 1.18, variation: 1.33 }),
  normal: Object.freeze({ cruise: 1, acceleration: 1, brakingZone: 1, cornerLoss: 1, variation: 1 }),
  hard: Object.freeze({ cruise: 1.035, acceleration: 1.04, brakingZone: 0.93, cornerLoss: 0.78, variation: 0.48 }),
})
export function raceDifficulty(value) {
  return value === 'easy' || value === 'hard' ? value : 'normal'
}
function rivalProfile(input, pace) {
  const spec = vehiclePhysics(input, rivalBase)
  return Object.freeze({
    pace,
    cruise: 49.5 * mix(1, spec.speed / rivalBase.speed, 0.48) * pace.cruise,
    acceleration: mix(1, spec.acceleration / rivalBase.acceleration, 0.8) * pace.acceleration,
    grip: mix(1, spec.grip / rivalBase.grip, 0.85),
    drift: mix(1, spec.drift / rivalBase.drift, 0.8),
  })
}
const smooth = (x) => {
  const t = clamp(x)
  return t * t * (3 - 2 * t)
}
// Plan the next corner from the driver's own track position, independent of the race gap.
// A small repeatable timing variation lets the driver miss the ideal line at some bends.
function rivalPlan(s, profile, bends) {
  const b = bends.find((turn) => s >= turn.start - 78 && s < turn.end + 26)
  if (!b) return { limit: profile.cruise, line: 1.28, slip: 0 }
  const sharp = abs(b.angle)
  const late = sin((b.index + 1) * 2.17) * profile.pace.variation
  const look = (35 + sharp * 7 + late * 4) * profile.pace.brakingZone
  const apex = 0.50 + late * 0.06
  const u = (s - b.start) / b.length
  const braking = smooth((s - b.start + look) / (look + b.length * 0.26))
  const exit = smooth((1.08 - u) / (1.08 - apex))
  const cornerLimit = profile.cruise - (2.9 + sharp * 2.42 + late * 0.55) * braking * exit / profile.grip * profile.pace.cornerLoss
  const turnPhase = smooth((u + 0.15) / (apex + 0.15)) * smooth((1.20 - u) / (1.20 - apex))
  const approach = smooth((s - b.start + 69) / 54) * smooth((0.26 - u) / 0.32)
  const unwind = smooth((u - apex) / (1.1 - apex)) * smooth((1.26 - u) / 0.44)
  const amount = clamp((sharp - 1.43) / 1.52)
  // Enter a controlled slide after turn-in, hold through the apex, then steer out.
  // Separate the body attitude from the speed plan: reading drift is not a speed bonus.
  const turnIn = 0.028 + late * 0.024
  const settle = smooth((u - turnIn) / 0.21) * smooth((1.10 - u) / (0.37 + late * 0.045))
  const angle = sharp >= 1.43 ? 0.46 + amount * 0.29 : 0
  const slide = angle * settle * profile.drift
  return {
    limit: cornerLimit,
    line: 1.28 + b.dir * (1.33 * turnPhase - 1.08 * approach - 0.94 * unwind),
    slip: b.dir * (slide + 0.095 * turnPhase * (1 - settle)),
  }
}
function rivalTick(bot, profile, course, forkLane = 0) {
  const { bends, splits, separation, features } = course
  const s = bot.s
  const plan = rivalPlan(s, profile, bends)
  const target = plan.limit + (bot.pad > 0 ? 13 : 0)
  const correction = target - bot.speed
  // A small deadband avoids flickering brake lamps while settling onto target speed.
  bot.braking = correction < -0.55
  const rate = correction < 0 ? 2.6 : 2.2 * profile.acceleration
  const accelerationLimit = (bot.pad ? 27 : 21.5) * profile.acceleration
  bot.speed += clamp(correction * rate, -17.0, accelerationLimit) * DT
  bot.s += bot.speed * DT
  const fork = splits.find(({ start, end }) => s > start - 68 && s < end + 15)
  const divided = separation(s) > 0
  const routeSide = divided ? Math.sign(bot.lane) || (fork ? fork.fast : 1) : forkLane || (fork ? fork.fast : 0)
  const targetLane = routeSide
    ? routeSide * 2.72
    : bot.side ? clamp(plan.line + bot.side * 1.48, -4, 4) : plan.line
  // Steering can change lanes for traffic; the longitudinal driver never reads that traffic.
  const steer = clamp((targetLane - bot.lane) * 3.1, -6.5, 6.5)
  bot.lane += steer * DT * (bot.flight > 0 ? 0.30 : 1)
  const driftTarget = bot.flight > 0 || bot.speed < 13 ? 0 : plan.slip
  const setting = abs(driftTarget) > abs(bot.slip)
  bot.slip = mix(bot.slip, driftTarget, DT * (setting ? 7 : 9))
  bot.drifting = !bot.flight && abs(bot.slip) > 0.26
  pickups(bot, features, true)
}
function opponent(grid) {
  return { s: grid, speed: 0, lane: 2.85, slip: 0, side: 0, flight: 0, pad: 0, cursor: 0, cooldown: 0, braking: false, drifting: false }
}
function crossing(car, time, finish) {
  return time - (car.s - finish) / car.speed
}
// Predict a trailing opponent's finish using the same deterministic simulation.
function rivalTime(bot, time, profile, course) {
  const car = { ...bot, side: 0 }
  let t = time
  while (car.s < course.finish) {
    rivalTick(car, profile, course)
    t += DT
  }
  return crossing(car, t, course.finish)
}

// Hold lateral order through a pass. Start opening space before the cars
// overlap, keeping the player's chosen line whenever there is room.
function spacePack(cars, player, separation) {
  const divided = cars.some(car => separation(car.s) > 0)
  for (const branch of divided ? [-1, 1] : [0]) {
    const row = cars.filter(car => !branch || (car.lane < 0 ? -1 : 1) === branch)
    if (!row.length || (!branch && row.length < 2)) continue
    row.sort((a, b) => a.lane - b.lane)
    const left = branch === 1 ? 1.45 : -4.35
    const right = branch === -1 ? -1.45 : 4.35
    let width = 2.9
    // Neighbours by lane need not be neighbours by distance: two cars
    // can be passing on either side of a third one several metres behind.
    const gap = (a, b) => width * smooth((8 - abs(a.s - b.s)) / 2.4)
    const lower = row.map(() => left)
    const upper = row.map(() => right)
    for (let i = 0; i < row.length; i++) {
      for (let j = 0; j < i; j++) lower[i] = max(lower[i], lower[j] + gap(row[i], row[j]))
    }
    // A late move by the player may squeeze three cars onto one branch.
    // Use the available width instead of forcing anyone across the island.
    const span = lower.at(-1) - left
    if (span > right - left) {
      const scale = (right - left) / span
      width *= scale
      for (let i = 0; i < row.length; i++) lower[i] = left + (lower[i] - left) * scale
    }
    for (let i = row.length - 1; i >= 0; i--) {
      for (let j = i + 1; j < row.length; j++) upper[i] = min(upper[i], upper[j] - gap(row[i], row[j]))
    }
    const pivot = row.includes(player) ? row.indexOf(player) : floor(row.length / 2)
    for (let i = pivot; i >= 0; i--) {
      for (let j = i + 1; j <= pivot; j++) upper[i] = min(upper[i], row[j].lane - gap(row[i], row[j]))
      row[i].lane = clamp(row[i].lane, lower[i], upper[i])
    }
    for (let i = pivot + 1; i < row.length; i++) {
      for (let j = 0; j < i; j++) lower[i] = max(lower[i], row[j].lane + gap(row[i], row[j]))
      row[i].lane = clamp(row[i].lane, lower[i], upper[i])
    }
  }
}

// A packed fork can fit two cars per branch. Let the outside driver
// choose the open lane on approach, never move across an existing divider.
function groupTick(bots, profiles, course, player) {
  const cars = player ? [player, ...bots] : bots.slice()
  const routes = bots.map(bot => {
    const fork = course.splits.find(f => bot.s > f.start - 68 && bot.s <= f.start)
    if (!fork) return 0
    const pack = cars.filter(car => abs(car.s - bot.s) < 20)
    if (pack.length <= 2) return fork.fast
    pack.sort((a, b) => (b.lane - a.lane) * fork.fast)
    return pack.indexOf(bot) < 2 ? fork.fast : -fork.fast
  })
  bots.forEach((bot, i) => rivalTick(bot, profiles[i], course, routes[i]))
  cars.sort((a, b) => b.s - a.s)
  for (let start = 0; start < cars.length;) {
    let end = start + 1
    while (end < cars.length && cars[end - 1].s - cars[end].s < 8) end++
    if (end - start > 1) spacePack(cars.slice(start, end), player, course.separation)
    start = end
  }
}

// Arcade tuning multipliers, not real-world performance measurements. Keep the
// default values at 1 so a Race without a selected vehicle drives as before.
const BASE_PHYSICS = Object.freeze({ speed: 1, acceleration: 1, grip: 1, drift: 1 })
function vehiclePhysics(input, fallback = BASE_PHYSICS) {
  if (!input || typeof input !== 'object') return fallback
  const spec = {}
  for (const key of Object.keys(BASE_PHYSICS)) {
    const value = input[key]
    spec[key] = Number.isFinite(value) && value > 0 ? clamp(value, 0.8, 1.25) : fallback[key]
  }
  return Object.freeze(spec)
}

export class Race {
  constructor(physics, rivalPhysics, course = DEFAULT_COURSE, difficulty = 'normal') {
    this.course = course
    this.difficulty = raceDifficulty(difficulty)
    const opponents = Array.isArray(rivalPhysics) && rivalPhysics.length === 3 ? rivalPhysics : [rivalPhysics]
    this.rivalProfiles = opponents.map(input => rivalProfile(input, opponentPace[this.difficulty]))
    this.rivalProfile = this.rivalProfiles[0]
    this.physics = vehiclePhysics(physics)
    this.player = { ...opponent(course.grid), lane: -2.85 }
    this.pickup = null
    this.collected = 0
    this.bots = this.rivalProfiles.map((_, i) => {
      const car = opponent(course.grid)
      if (i > 0) car.s -= 8
      if (i === 1) car.lane *= -1
      return car
    })
    this.bot = this.bots[0]
    this.botFinishes = this.bots.map(() => 0)
    this.projected = this.bots.map(() => false)
    this.time = 0
    this.index = 0
    this.combo = 0
    this.longest = 0
    this.perfect = 0
    this.steer = 0
    this.vx = 0
    this.charge = 0
    this.nitro = 0
    this.impact = 0
    this.hits = 0
    this.aligned = 0
    this.scraped = false
    this.down = false
    this.slideTime = 0
    this.slideHitsWall = false
    this.slideCooldown = 0
    this.lastDrift = null
    this.boost = 0
    this.last = null
    this.finish = 0
    this.rivalFinish = 0
  }
  get turn() {
    return this.course.bends[this.index]
  }
  get drifting() {
    return this.down && this.steer !== 0 && this.player.speed > 10 && !this.player.flight
  }
  get inScoredTurn() {
    return !!this.turn && this.player.s >= this.turn.start && this.player.s < this.turn.end
  }
  get eta() {
    return this.turn ? (this.turn.start - this.player.s) / max(10, this.player.speed) : Infinity
  }
  spray() {
    if (this.charge < 1 || this.nitro > 0 || this.finish) return
    this.charge = 0
    this.nitro = 2.15
    this.player.speed = max(this.player.speed, 53)
  }
  press() {
    if (this.down || this.finish) return
    this.down = true
    this.slideTime = 0
    this.slideHitsWall = false
  }
  cancelDrift() {
    this.down = false
    this.slideTime = 0
    this.slideHitsWall = false
  }
  release() {
    if (!this.down) return
    const duration = this.slideTime
    const clean = !this.slideHitsWall && !this.player.flight
    this.cancelDrift()
    const minimum = 0.32 / this.physics.drift
    if (!clean || this.finish || this.slideCooldown > 0 || duration < minimum) return
    const strength = clamp((duration - minimum) / 1.05)
    this.boost = max(this.boost, 0.64 + strength * 0.94)
    this.charge = min(1, this.charge + 0.16 + strength * 0.39)
    this.slideCooldown = 0.9
    this.lastDrift = { time: this.time }
  }
  scoreTurn() {
    // The lap grades how much of the turn was held cleanly, not when a button was pressed.
    const coverage = this.aligned / this.turn.length
    let grade = 'MISS'
    if (!this.scraped && coverage >= 0.18) grade = 'GOOD'
    if (!this.scraped && coverage >= 0.43) grade = 'GREAT'
    if (!this.scraped && coverage >= 0.72) grade = 'PERFECT'
    const hint = this.scraped ? '擦墙影响评分' : grade === 'MISS' ? '本弯漂移不足' : '按弯内漂移距离评分'
    this.last = { grade, time: this.time, index: this.index, hint }
    this.index++
    this.aligned = 0
    this.scraped = false
    if (grade === 'PERFECT') {
      this.combo++
      this.perfect++
      this.longest = max(this.longest, this.combo)
    } else this.combo = 0
  }
  // Integrate lateral velocity relative to the road. Turning in counteracts
  // outward slip; steering through a drift progressively tightens the line.
  drive(p, b, w) {
    const { sweep, separation, finish, features } = this.course
    const initialS = p.s
    const dir = b ? b.dir : 0,
      strength = b ? abs(b.angle) : 0
    const input = this.steer,
      amount = abs(input),
      inward = max(0, input * dir),
      slide = this.drifting
    const inBend = b ? clamp((p.s - b.start + 6) / 12) * clamp((b.end + 6 - p.s) / 12) : 0
    const { speed, acceleration, grip, drift } = this.physics
    const outward = (dir * inBend * (4.8 + strength * 0.8)) / grip
    const response = slide ? 6 * drift : 11 * grip
    const camber = (sweep(p.s + 1) - sweep(p.s - 1)) * 28 * clamp(p.speed / 46)
    let lateral = input * (slide ? mix(4.3, 7, inBend) : 9) - outward - camber
    if (slide && inward > 0) {
      // Interpolate from passive outward slip to the guided full-lock line.
      // Scaling the blend alone would oversteer near full lock on the inside.
      const guided = dir * 3.4 - p.lane * 1.6
      lateral = mix(lateral, mix(guided, -outward - camber, 1 - inward), inBend)
    }
    this.vx = mix(this.vx, lateral * clamp(p.speed / 20), DT * response)
    const previousSide = p.lane < 0 ? -1 : 1
    const island = separation(p.s)
    p.lane += this.vx * DT * (p.flight > 0 ? 0.28 : 1)
    if (island > 0 && p.lane * previousSide < min(1.14, island)) {
      p.lane = previousSide * min(1.14, island)
      this.vx = previousSide * max(0, this.vx * previousSide)
    }
    p.slip = mix(p.slip, slide ? input * 0.63 : this.vx * 0.022 + input * 0.075, DT * (slide ? 9 : 12))
    const edge = 5.22 - abs(p.slip) * 1.3
    this.impact = max(0, this.impact - DT)
    if (abs(p.lane) > edge) {
      const side = Math.sign(p.lane)
      p.lane = side * edge
      if (this.impact === 0 && this.vx * side > 1) {
        this.impact = 0.64
        this.hits++
        if (this.inScoredTurn) this.scraped = true
        if (this.down) this.slideHitsWall = true
        this.boost = this.nitro = p.pad = 0
        p.speed = max(14, p.speed * 0.63)
        this.vx = -side * 5
      } else if (this.vx * side > 0) this.vx = 0
    }
    // Residual slip after easing off must not earn credit at tiny stick offsets.
    const cleanSlide = slide && amount * 0.63 >= 0.17 && abs(p.slip) >= 0.17
    if (cleanSlide && !this.slideHitsWall) this.slideTime += DT * amount
    this.slideCooldown = max(0, this.slideCooldown - DT)
    const leader = this.bots.length === 1 ? this.bot.s : max(...this.bots.map(car => car.s))
    if (this.last && this.last.grade !== 'MISS') chase(p, leader - p.s, finish)
    // Reduce corner braking as a clean, aligned slide unwinds. This only
    // preserves momentum through the turn; it cannot raise straight-line speed.
    const phase = b ? (p.s - b.start) / b.length : 0
    const cleanLine = cleanSlide && !this.slideHitsWall && !this.impact
      ? smooth((inward - 0.25) / 0.50) * smooth((edge - abs(p.lane) - 0.3) / 0.9)
      : 0
    const driftRetention = cleanLine * w * inBend * (1.7 + 4.3 * smooth((phase - 0.44) / 0.37))
    const targetSpeed =
      46 * speed +
      3.1 * draft(leader - p.s, p.s, finish) -
      (w * (4.5 + strength * 2.75 + 4.5 * (1 - inward))) / grip -
      (slide ? (inBend > 0.5 ? mix(5.5, 1.25, inward) : 1.25) : 0) +
      driftRetention +
      (this.nitro > 0 ? 23 : p.pad > 0 ? 18 : this.boost > 0 ? 15 : 0)
    const correction = targetSpeed - p.speed
    const responseRate = correction > 0 ? 3.8 * acceleration : 3.8
    p.speed += clamp(correction * responseRate, -23, (this.nitro ? 48 : 25) * acceleration) * DT
    p.s += p.speed * DT
    while (this.turn && p.s >= this.turn.start) {
      const turn = this.turn
      if (cleanSlide && input * turn.dir > 0) {
        this.aligned += amount * max(0, min(p.s, turn.end) - max(initialS, turn.start))
      }
      if (p.s < turn.end) break
      this.scoreTurn()
    }
    const pickup = pickups(p, features)
    if (pickup) {
      this.pickup = { kind: pickup, time: this.time }
      this.collected++
      if (pickup === 'charge') this.charge = min(1, this.charge + 0.5)
    }
    this.boost = max(0, this.boost - DT)
    this.nitro = max(0, this.nitro - DT)
  }
  tick() {
    if (this.finish) return
    const p = this.player,
      s = p.s,
      b = curve(s, this.course.bends)
    this.drive(p, b, weight(s, b))
    if (this.bots.length > 1) {
      this.tickGroup()
      return
    }
    const { separation } = this.course
    const bot = this.bot
    if (abs(bot.s - s) > 15) bot.side = 0
    if (abs(bot.s - s) < 14 && !bot.side) bot.side = p.lane > 1 ? -1 : 1
    rivalTick(bot, this.rivalProfile, this.course)
    // The opponent yields the inside line when a pass starts.
    if (
      abs(bot.s - p.s) < 5.6 &&
      abs(bot.lane - p.lane) < 2.9 &&
      !((separation(p.s) > 0 || separation(bot.s) > 0) && bot.lane * p.lane < 0)
    ) {
      const side = p.lane > bot.lane ? 1 : -1
      const lane = bot.lane + side * 2.9
      if (separation(p.s) > 0 || separation(bot.s) > 0) {
        // Reserve a car width for each driver within the shared branch.
        const branch = Math.sign(p.lane)
        if (branch === side) {
          p.lane = branch * 4.25
          bot.lane = branch * 1.35
        } else {
          p.lane = branch * 1.35
          bot.lane = branch * 4.25
        }
      } else if (abs(lane) > 4.8) bot.lane = p.lane - side * 2.9
      else p.lane = lane
      if (this.vx * side < 0) this.vx = 0
    }
    this.time += DT
    if (!this.rivalFinish && this.bot.s >= this.course.finish) this.rivalFinish = crossing(this.bot, this.time, this.course.finish)
    if (p.s >= this.course.finish) {
      this.finish = crossing(p, this.time, this.course.finish)
      if (!this.rivalFinish) {
        this.projected[0] = true
        this.rivalFinish = rivalTime(this.bot, this.time, this.rivalProfile, this.course)
      }
    }
  }
  tickGroup() {
    const p = this.player
    const lane = p.lane
    groupTick(this.bots, this.rivalProfiles, this.course, p)
    if ((p.lane - lane) * this.vx < 0) this.vx = 0
    this.time += DT
    this.recordCrossings(this.bots, this.time)
    if (p.s < this.course.finish) return
    this.finish = crossing(p, this.time, this.course.finish)
    // Continue the entire field on copies: remaining cars can still interact
    // and choose different fork routes. Freeze the live scene at the line.
    const cars = this.bots.map(car => ({ ...car }))
    let time = this.time
    while (this.botFinishes.includes(0)) {
      groupTick(cars, this.rivalProfiles, this.course)
      time += DT
      this.recordCrossings(cars, time, true)
    }
  }
  recordCrossings(cars, time, projected = false) {
    cars.forEach((car, i) => {
      if (this.botFinishes[i] || car.s < this.course.finish) return
      const finish = crossing(car, time, this.course.finish)
      this.botFinishes[i] = finish
      this.projected[i] = projected
      if (!this.rivalFinish || finish < this.rivalFinish) this.rivalFinish = finish
    })
  }
  standings() {
    const cars = [this.player, ...this.bots]
    const rows = cars.map((_, index) => ({
      index,
      finish: !index ? this.finish : this.bots.length === 1 ? this.rivalFinish : this.botFinishes[index - 1],
      projected: index > 0 && this.projected[index - 1],
    }))
    rows.sort((a, b) => {
      // A dead heat is not a win, matching the duel's strict finish check.
      if (a.finish || b.finish) return (a.finish || Infinity) - (b.finish || Infinity) || b.index - a.index
      return cars[b.index].s - cars[a.index].s
    })
    return rows.map((row, i) => ({ ...row, rank: i + 1 }))
  }
  report() {
    const target = this.rivalFinish
    const place = this.bots.length === 1
      ? (this.finish < target ? 1 : 2)
      : this.standings().find(row => row.index === 0).rank
    const win = place === 1
    return {
      win,
      place,
      delta: target - this.finish,
      rank: win ? (this.perfect >= Math.ceil(this.course.bends.length * 5 / 6) ? 'S' : 'A') : this.perfect >= 5 ? 'B' : 'C',
    }
  }
}
export function format(time) {
  const t = Math.floor(time * 100)
  const two = (n) => ('0' + n).slice(-2)
  return two(floor(t / 6000)) + ':' + two(floor(t / 100) % 60) + '.' + two(t % 100)
}
