import { EQUIPMENT } from './garage-economy.js'

// Stable save IDs; descriptions and tab labels can change without migrating saves.
const stock = description => ({ id: 'stock', label: '原厂', description })
const slots = [
  ['paint', '车漆', 'appearance', '保留这辆车的原厂配色。'],
  ['wheels', '轮毂', 'appearance', '保留原厂轮毂。'],
  ['body', '车身套件', 'appearance', '保留原厂车身轮廓。'],
  ['tip', '排气尾嘴', 'appearance', '保留原厂尾嘴。'],
  ['decal', '车贴', 'appearance', '不叠加车贴，保留当前车漆和涂装。'],
  ['lights', '灯光', 'appearance', '保留原厂灯组，不加装底灯。'],
  ['engine', '引擎', 'performance', '保留原厂动力和引擎声。'],
  ['gears', '齿比', 'performance', '保留原厂加速和极速。'],
  ['tires', '轮胎', 'performance', '保留原厂轮胎特性。'],
  ['chassis', '底盘', 'performance', '保留原厂转向和漂移反应。'],
  ['exhaust', '排气声浪', 'performance', '保留原厂排气声。'],
]

const compatible = (item, vehicleId) => !item.compatible || item.compatible.includes(vehicleId)
function buildSlots(vehicleId) {
  return Object.freeze(slots.map(([id, label, group, stockDescription]) => {
    const options = [stock(stockDescription)]
    for (const item of EQUIPMENT) {
      if (item.slot !== id || !compatible(item, vehicleId)) continue
      options.push({ id: item.option, label: item.name, description: item.description, equipment: item.id })
    }
    return Object.freeze({ id, label, group, options: Object.freeze(options.map(Object.freeze)) })
  }))
}

const regular = buildSlots()
const special = new Map()
for (const item of EQUIPMENT) {
  for (const id of item.compatible || []) if (!special.has(id)) special.set(id, buildSlots(id))
}
export function tuningSlots(vehicleId) {
  return special.get(vehicleId) || regular
}

export function normalizeTune(vehicleId, raw) {
  const saved = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}
  const tune = {}
  for (const { id, options } of tuningSlots(vehicleId)) {
    const choice = Object.prototype.hasOwnProperty.call(saved, id) ? saved[id] : undefined
    tune[id] = options.some(part => part.id === choice) ? choice : 'stock'
  }
  return tune
}

// Each change is a percentage of that car's stock spec. Add rather than
// compound: installation order doesn't matter and all combinations stay
// inside Race's [0.8, 1.25] bounds. Cosmetics and exhaust never enter here.
const effects = {
  engine: {
    sport: { speed: 2.2, acceleration: 3, grip: -2.5 },
    response: { speed: -1.1, acceleration: 3.5 },
    torque: { acceleration: 3.7, speed: -1.5, drift: 1 },
    rev: { speed: 3, acceleration: -3 },
    linear: { acceleration: 2, drift: 0.8, speed: -0.4 },
    midrange: { acceleration: 2.8, speed: 0.6, drift: -1.2 },
  },
  gears: {
    short: { speed: -0.5, acceleration: 7.5 },
    long: { speed: 1.3, acceleration: -8 },
    mountain: { speed: -0.8, acceleration: 4.5 },
    close: { speed: 0.6, acceleration: 2.1 },
    overdrive: { speed: 2, acceleration: -9 },
    sprint: { acceleration: 6, drift: 0.4, speed: -1.6 },
    hill: { acceleration: 3.2, speed: 0.3, grip: -0.8 },
  },
  tires: {
    grip: { grip: 3, drift: -4 },
    drift: { grip: -2, drift: 6 },
    touring: { grip: 1.8, drift: 1.4, acceleration: -1.5 },
    progressive: { grip: 1, drift: 2.5, acceleration: -1.6 },
    endurance: { speed: 0.8, grip: 1, drift: -2 },
    soft: { grip: 3.2, drift: -2, speed: -1 },
    radial: { acceleration: -0.5, grip: 1.4, drift: 0.8 },
    semislick: { grip: 3.1, drift: -1, acceleration: -2.5 },
    allround: { grip: 1.2, drift: 2, speed: -0.7 },
  },
  chassis: {
    grip: { grip: 1.8, drift: -3 },
    drift: { grip: -1.5, drift: 4 },
    balanced: { grip: 1.3, drift: 2, speed: -1 },
    lightweight: { acceleration: 0.5, drift: 1.9, grip: -1 },
    stiff: { grip: 1.7, drift: -1, speed: -0.6 },
    compliant: { drift: 3, grip: 0.5, speed: -1.4 },
    quick: { drift: 2.8, grip: -0.7, speed: -0.5 },
    settled: { grip: 1.6, speed: 0.4, drift: -2.4 },
  },
}

export function tuneVehicle(vehicle, raw) {
  const tune = normalizeTune(vehicle.id, raw)
  const { paint, wheels, body, tip, decal, lights, engine, exhaust, gears } = tune
  const delta = { speed: 0, acceleration: 0, grip: 0, drift: 0 }
  let performanceModified = false
  for (const [slot, choices] of Object.entries(effects)) {
    const part = choices[tune[slot]]
    if (!part) continue
    performanceModified = true
    for (const [stat, percent] of Object.entries(part)) delta[stat] += percent
  }
  let physics = vehicle.physics
  if (performanceModified) {
    physics = { ...physics }
    for (const stat of Object.keys(delta)) physics[stat] *= 1 + delta[stat] / 100
    Object.freeze(physics)
  }
  return { tune, physics, visual: { paint, wheels, body, tip, decal, lights }, sound: { engine, exhaust, gears }, performanceModified }
}
