import { EQUIPMENT } from './garage-economy.js'

// Stable save IDs; descriptions and tab labels can change without migrating saves.
const stock = description => ({ id: 'stock', label: '原厂', description })
const catalog = [
  ['paint', '车漆', 'appearance', [
    stock('保留这辆车的原厂配色。'),
    { id: 'midnight', label: '午夜蓝', description: '深蓝车身，适合夜间山路。' },
    { id: 'ivory', label: '象牙白', description: '柔和的暖白色车身。' },
    { id: 'crimson', label: '绯红', description: '换上醒目的红色车漆。' },
    { id: 'livery', label: '专属涂装', description: '换上这辆车独有的拉花。' },
  ]],
  ['wheels', '轮毂', 'appearance', [
    stock('保留原厂轮毂。'),
    { id: 'graphite', label: '石墨黑', description: '深色轮毂，弱化轮圈反光。' },
    { id: 'silver', label: '亮银', description: '亮色轮圈，与深色车身形成对比。' },
    { id: 'bronze', label: '古铜', description: '暖铜色轮圈，带一点复古感。' },
  ]],
  ['body', '车身套件', 'appearance', [
    stock('保留原厂车身轮廓。'),
    { id: 'lip', label: '前唇', description: '加装前唇与侧裙，只改变外观。' },
    { id: 'wing', label: '尾翼', description: '加装运动尾翼，不改变抓地力。' },
    { id: 'special', label: '专属套件', description: '这辆车独有的车身造型，不影响性能。' },
  ]],
  ['tip', '排气尾嘴', 'appearance', [
    stock('保留原厂尾嘴。'),
    { id: 'dual', label: '双出', description: '双出尾嘴，只改变外观，不改变声浪。' },
  ]],
  ['engine', '引擎', 'performance', [
    stock('保留原厂动力和引擎声。'),
    { id: 'sport', label: '运动', description: '加速和极速更高，引擎声改变，过弯抓地略降。' },
  ]],
  ['gears', '齿比', 'performance', [
    stock('保留原厂加速和极速。'),
    { id: 'short', label: '短齿比', description: '起步和出弯提速更快，直道极速略低。' },
    { id: 'long', label: '长齿比', description: '直道极速更高，起步和再加速变慢。' },
  ]],
  ['tires', '轮胎', 'performance', [
    stock('保留原厂轮胎特性。'),
    { id: 'grip', label: '抓地胎', description: '弯中更能保速，漂移蓄能需要多滑一段。' },
    { id: 'drift', label: '漂移胎', description: '短漂更容易攒出小喷，弯中抓地略降。' },
  ]],
  ['chassis', '底盘', 'performance', [
    stock('保留原厂转向和漂移反应。'),
    { id: 'grip', label: '抓地设定', description: '普通转向响应更快，漂移换向稍慢。' },
    { id: 'drift', label: '漂移设定', description: '漂移换向更快，普通转向稍慢。' },
  ]],
  ['exhaust', '排气声浪', 'performance', [
    stock('保留原厂排气声。'),
    { id: 'street', label: '街道', description: '声浪更低沉，不影响性能。' },
    { id: 'race', label: '赛道', description: '声浪更明亮、粗犷，不影响性能。' },
  ]],
]

function buildSlots(exclusive) {
  return Object.freeze(catalog.map(([id, label, group, choices]) => {
    const options = choices.filter(part => exclusive || (part.id !== 'special' && part.id !== 'livery'))
    for (const item of EQUIPMENT.filter(item => item.slot === id)) {
      options.push({ id: item.option, label: item.name, description: item.description, equipment: item.id })
    }
    return Object.freeze({ id, label, group, options: Object.freeze(options.map(Object.freeze)) })
  }))
}

const regular = buildSlots(false)
const featured = buildSlots(true)
export function tuningSlots(vehicleId) {
  return vehicleId === 'ae86' || vehicleId === 'fd3s' ? featured : regular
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
  engine: { sport: { speed: 2.2, acceleration: 3, grip: -2.5 } },
  gears: {
    short: { speed: -0.5, acceleration: 7.5 },
    long: { speed: 1.3, acceleration: -8 },
    mountain: { speed: -0.8, acceleration: 4.5 },
  },
  tires: {
    grip: { grip: 3, drift: -4 },
    drift: { grip: -2, drift: 6 },
    touring: { grip: 1.8, drift: 1.4, acceleration: -1.5 },
  },
  chassis: {
    grip: { grip: 1.8, drift: -3 },
    drift: { grip: -1.5, drift: 4 },
    balanced: { grip: 1.3, drift: 2, speed: -1 },
  },
}

export function tuneVehicle(vehicle, raw) {
  const tune = normalizeTune(vehicle.id, raw)
  const { paint, wheels, body, tip, engine, exhaust, gears } = tune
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
  return { tune, physics, visual: { paint, wheels, body, tip }, sound: { engine, exhaust, gears }, performanceModified }
}
