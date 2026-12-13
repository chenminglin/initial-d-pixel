// First Stage roster. Ratings compare our arcade tuning, not dyno figures.
const models = [
  ['ae86', 'Toyota Sprinter Trueno GT-APEX', '藤原拓海', '秋名', 'FR', '#eae7e2',
    '黑白熊猫配色，轻巧灵活。直线不占优，但容易把车稳在弯心。',
    1.00, 1.00, 1.00, 1.00],
  ['fc3s', 'Mazda Savanna RX-7 ∞ III', '高桥凉介', 'RedSuns', 'FR', '#cae8ff',
    '白色转子跑车，入弯稳定，动力与转向反应最均衡。',
    1.037, 1.045, 1.090, 1.045],
  ['fd3s', 'Mazda ɛ̃fini RX-7 Type R', '高桥启介', 'RedSuns', 'FR', '#ffc94a',
    '黄色车身与尾翼；出弯提速更猛，也更考验松手时机。',
    1.055, 1.105, 1.015, 0.96],
  ['r32', 'Nissan Skyline GT-R V·spec II', '中里毅', 'NightKids', '4WD', '#c7c8d7',
    '枪灰车身、四圆尾灯。四驱抓地强，适合走线冲刺，漂移窗口较窄。',
    1.024, 1.115, 1.18, 0.92],
  ['s13', "Nissan Silvia K's", '池谷浩一郎', 'SpeedStars', 'FR', '#78caa6',
    '绿灰双色车身。直道偏慢，但漂移容易控制，适合熟悉弯道。',
    0.988, 0.960, 0.985, 1.12],
  ['eg6', 'Honda Civic SiR II', '庄司慎吾', 'NightKids', 'FF', '#f07e6d',
    '短小的红色掀背车，指向灵敏；前驱更适合利用抓地过弯。',
    0.994, 1.028, 1.119, 0.945],
]
const limits = { speed: [0.985, 1.055], accel: [0.94, 1.12], grip: [0.96, 1.19], drift: [0.92, 1.12] }
function rating(value, name) {
  const [min, max] = limits[name]
  return Math.round(10 * (1 + 4 * Math.max(0, Math.min(1, (value - min) / (max - min))))) / 10
}
export const VEHICLES = Object.freeze(models.map(
  ([id, name, driver, team, drive, accent, desc, speed, acceleration, grip, drift]) => {
    return Object.freeze({
      id, name, driver, team, drive, accent, desc,
      physics: Object.freeze({ speed, acceleration, grip, drift }),
      ratings: Object.freeze({ speed: rating(speed, 'speed'), accel: rating(acceleration, 'accel'), grip: rating(grip, 'grip'), drift: rating(drift, 'drift') }),
    })
  },
))
export const DEFAULT_VEHICLE = VEHICLES[0]
export const vehicleById = (id) => VEHICLES.find((vehicle) => vehicle.id === id)
