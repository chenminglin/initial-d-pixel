// Initial D roster. Ratings compare our arcade tuning, not dyno figures.
const models = [
  ['ae86', 'Toyota Sprinter Trueno GT-APEX', '藤原拓海', '秋名', 'FR', '#eae7e2',
    '黑白熊猫配色，轻巧灵活。直线不占优，但容易把车稳在弯心。',
    1.00, 1.00, 1.00, 1.00],
  ['fc3s', 'Mazda Savanna RX-7 ∞ III', '高桥凉介', 'RedSuns', 'FR', '#cae8ff',
    '白色转子跑车，入弯稳定，动力与转向反应最均衡。',
    1.037, 1.045, 1.090, 1.045],
  ['fd3s', 'Mazda ɛ̃fini RX-7 Type R', '高桥启介', 'RedSuns', 'FR', '#ffc94a',
    '黄色车身与尾翼；出弯提速更猛，甩尾时需要更细的方向控制。',
    1.055, 1.105, 1.015, 0.96],
  ['r32', 'Nissan Skyline GT-R V·spec II', '中里毅', 'NightKids', '4WD', '#c7c8d7',
    '枪灰车身、四圆尾灯。四驱抓地强，适合走线冲刺，漂移反应比较沉。',
    1.024, 1.115, 1.18, 0.92],
  ['s13', "Nissan Silvia K's", '池谷浩一郎', 'SpeedStars', 'FR', '#78caa6',
    '绿灰双色车身。直道偏慢，但漂移容易控制，适合熟悉弯道。',
    0.988, 0.960, 0.985, 1.12],
  ['eg6', 'Honda Civic SiR II', '庄司慎吾', 'NightKids', 'FF', '#f07e6d',
    '短小的红色掀背车，指向灵敏；前驱更适合利用抓地过弯。',
    0.994, 1.028, 1.119, 0.945],
  ['sileighty', 'Nissan SilEighty RPS13', '佐藤真子／沙雪', 'Impact Blue', 'FR', '#7885f2',
    '蓝紫色混合车身。入弯和回正都容易预判，松开漂移键的时机也更宽容。',
    1.012, 1.04, 1.048, 1.092, 'SIL80'],
  ['evo3', 'Mitsubishi Lancer GSR Evolution III', '须藤京一', 'Emperor', '4WD', '#a2a6b4',
    '炭灰色四驱房车，起步与再加速很强；漂移容错小，适合走干净的出弯线。',
    1.039, 1.119, 1.075, 0.936, 'EVO III'],
  ['sw20', 'Toyota MR2 G-Limited SW20', '小柏凯', '日光', 'MR', '#8987df',
    '蓝紫色中置引擎跑车，入弯反应敏捷；漂移时机偏紧，需要更早计划松手。',
    1.016, 1.07, 1.14, 0.933, 'SW20'],
  ['ap1', 'Honda S2000 AP1', '城岛俊也', 'Purple Shadow', 'FR', '#628bd9',
    '深蓝色敞篷跑车，过弯节奏流畅，漂移判定宽松；不靠起步爆发。',
    1.021, 1.03, 1.024, 1.12, 'AP1'],
  ['gc8', 'Subaru Impreza WRX STI Type R Version V', '藤原文太', '秋名', '4WD', '#628de7',
    '蓝色四驱双门车。高速转向稳，连续弯更能保住速度，直线极速则不突出。',
    1.015, 1.088, 1.19, 0.985, 'GC8'],
  ['ea11r', 'Suzuki Cappuccino EA11R', '坂本', '埼玉北西联盟', 'FR', '#ed6b70',
    '红色轻型跑车。直线和起步都偏慢，转向反应灵活，靠连续干净的弯道追时间。',
    0.985, 0.94, 1.107, 1.08, 'EA11R'],
  ['levin', 'Toyota Corolla Levin GT-APEX AE86', '秋山涉', '埼玉北西联盟', 'FR', '#f1efea',
    '出弯加速利落，容易接上下一次甩尾。进弯前稍收速度，更好守住内线。',
    1.009, 1.063, 0.998, 1.109, 'LEVIN'],
  ['ek9', 'Honda Civic Type R EK9', '舘智幸', '东堂塾', 'FF', '#ffda23',
    '前驱抓地强，连续弯能稳稳贴线。提前回正，比长时间拖着漂移更快。',
    1.018, 1.051, 1.167, 0.955],
  ['evo4', 'Mitsubishi Lancer Evolution IV CN9A', '岩城清次', 'Emperor', '4WD', '#edeff5',
    '四驱起步快，出弯不易甩开车尾。多用短漂，把加速留给直道。',
    1.033, 1.113, 1.146, 0.947, 'EVO IV'],
  ['sxe10', 'Toyota Altezza RS200', '秋山延彦', '埼玉北西联盟', 'FR', '#aebdca',
    '后驱房车，抓地和漂移都容易掌握。起步不抢眼，长直道能慢慢拉开差距。',
    1.029, 1.014, 1.082, 1.068],
]
const limits = { speed: [0.985, 1.055], accel: [0.94, 1.12], grip: [0.96, 1.19], drift: [0.92, 1.12] }
function rating(value, name) {
  const [min, max] = limits[name]
  return Math.round(10 * (1 + 4 * Math.max(0, Math.min(1, (value - min) / (max - min))))) / 10
}
export const VEHICLES = Object.freeze(models.map(
  ([id, name, driver, team, drive, accent, desc, speed, acceleration, grip, drift, shortName = id.toUpperCase()]) => {
    return Object.freeze({
      id, name, shortName, driver, team, drive, accent, desc,
      physics: Object.freeze({ speed, acceleration, grip, drift }),
      ratings: Object.freeze({ speed: rating(speed, 'speed'), accel: rating(acceleration, 'accel'), grip: rating(grip, 'grip'), drift: rating(drift, 'drift') }),
    })
  },
))
export const DEFAULT_VEHICLE = VEHICLES[0]
export const vehicleById = (id) => VEHICLES.find((vehicle) => vehicle.id === id)

// Both positions draw from the same roster, but a driver can't race themselves.
export function rivalVehicleFor(playerId, rivalId) {
  const chosen = rivalId !== playerId && vehicleById(rivalId)
  return chosen || vehicleById(playerId === 'fd3s' ? 'fc3s' : 'fd3s')
}

export function randomRivals(playerId, count = 3, random = Math.random) {
  const pool = VEHICLES.filter((vehicle) => vehicle.id !== playerId)
  const selected = []
  for (let i = 0; i < count && pool.length; i++) {
    const n = random()
    const index = Number.isFinite(n) ? Math.max(0, Math.min(pool.length - 1, Math.floor(n * pool.length))) : 0
    selected.push(pool.splice(index, 1)[0])
  }
  return selected
}
