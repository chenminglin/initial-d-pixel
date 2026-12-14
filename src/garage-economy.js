import { COURSES, courseById } from './course.js'

// Purchases are permanent across compatible vehicles. A milestone opens
// the listing without spending points or changing any saved car.
const categoryBySlot = {
  paint: 'appearance', decal: 'appearance', lights: 'appearance', wheels: 'appearance', body: 'appearance',
  engine: 'drive', gears: 'drive',
  tires: 'handling', chassis: 'handling',
  exhaust: 'sound', tip: 'sound',
}
const exclusive = Object.freeze(['ae86', 'fd3s'])
const always = () => true
function item(slot, option, name, price, description, requirement = '', unlock = always) {
  const part = { id: slot + ':' + option, slot, option, name, category: categoryBySlot[slot], price, description, requirement, unlock }
  if (part.id === 'paint:livery' || part.id === 'body:special') part.compatible = exclusive
  return Object.freeze(part)
}

// Keep the old, freely selectable workshop set distinct from later additions.
// Migration must not silently grant every future item without a milestone.
const legacyParts = [
  item('paint', 'midnight', '午夜蓝车漆', 60, '深蓝车身，适合夜间山路。'),
  item('paint', 'ivory', '象牙白车漆', 60, '柔和的暖白色车身。'),
  item('paint', 'crimson', '绯红车漆', 80, '换上醒目的红色车漆。'),
  item('paint', 'livery', '专属涂装', 280, '为 AE86 和 FD3S 换上各自的专属拉花。'),
  item('wheels', 'graphite', '石墨黑轮毂', 60, '深色轮毂，弱化轮圈反光。'),
  item('wheels', 'silver', '亮银轮毂', 80, '亮色轮圈，与深色车身形成对比。'),
  item('wheels', 'bronze', '古铜轮毂', 100, '暖铜色轮圈，带一点复古感。'),
  item('body', 'lip', '前唇', 150, '加装前唇与侧裙，只改变外观。'),
  item('body', 'wing', '运动尾翼', 240, '加装运动尾翼，不改变抓地力。'),
  item('body', 'special', '专属套件', 420, 'AE86 和 FD3S 专属车身造型，不影响性能。'),
  item('tip', 'dual', '双出尾嘴', 90, '只改变尾嘴外观，不改变声浪。'),
  item('engine', 'sport', '运动引擎', 480, '加速 +3%、极速 +2.2%、抓地 −2.5%，引擎声改变。'),
  item('gears', 'short', '短齿比', 120, '加速 +7.5%、极速 −0.5%，起步和出弯提速更快。'),
  item('gears', 'long', '长齿比', 160, '极速 +1.3%、加速 −8%，适合长直道。'),
  item('tires', 'grip', '抓地胎', 120, '抓地 +3%、漂移 −4%，弯中更能保速。'),
  item('tires', 'drift', '漂移胎', 120, '漂移 +6%、抓地 −2%，短漂更容易攒出小喷。'),
  item('chassis', 'grip', '抓地悬挂', 220, '抓地 +1.8%、漂移 −3%，普通转向响应更快。'),
  item('chassis', 'drift', '漂移悬挂', 220, '漂移 +4%、抓地 −1.5%，漂移换向更快。'),
  item('exhaust', 'street', '街道排气', 100, '声浪更低沉，不影响性能。'),
  item('exhaust', 'race', '赛道排气', 180, '声浪更明亮、粗犷，不影响性能。'),
]
export const LEGACY_FREE_EQUIPMENT_IDS = Object.freeze(legacyParts.map(part => part.id))

const expandedParts = [
  item('paint', 'sunset', '落日橙车漆', 90, '偏红的亮橙车身，夜路上更醒目。'),
  item('paint', 'steel', '雾钢灰车漆', 110, '偏蓝的冷灰车漆，保留原车双色分区。'),
  item('wheels', 'white', '拉力白轮毂', 100, '深轮胎配白色轮圈，像山路拉力赛车。'),
  item('wheels', 'champagne', '香槟金轮毂', 150, '浅金轮圈，颜色比古铜更亮。'),
  item('body', 'skirt', '黑色宽边侧裙', 210, '车身侧面多一条低矮黑边，不改变性能。'),
  item('tip', 'carbon', '碳黑方形尾嘴', 145, '用宽扁的黑色方尾嘴替代圆尾嘴，不改声浪。'),
  item('engine', 'response', '山路响应引擎', 360, '加速 +3.5%、极速 −1.1%，油门声更清脆。',
    '累计获胜 2 场', p => p.wins >= 2),
  item('gears', 'close', '密齿比变速箱', 255, '加速 +2.1%、极速 +0.6%，高挡换挡更密集。'),
  item('tires', 'progressive', '渐进漂移胎', 200, '抓地 +1%、漂移 +2.5%、加速 −1.6%，适合连续弯。'),
  item('chassis', 'lightweight', '轻量底盘', 340, '加速 +0.5%、漂移 +1.9%、抓地 −1%。',
    '完赛 3 场且至少 1 场零撞墙', p => p.finishes >= 3 && p.clean >= 1),
  item('exhaust', 'quiet', '消音街道排气', 115, '高音和粗糙声更少，不改变性能。'),
  item('exhaust', 'resonant', '共鸣排气', 260, '中低频更饱满，尾音更粗，不改变性能。',
    '完成 1 场四车赛', p => p.group >= 1),
]
const mountainSeries = [
  item('paint', 'violet', '霓虹紫车漆', 120, '高饱和的紫色，衬出车窗与车身的明暗反差。'),
  item('paint', 'amber', '琥珀黄车漆', 90, '金黄中带一点橙，搭深色轮圈更醒目。'),
  item('wheels', 'crimson', '绯红轮毂', 100, '鲜红轮圈配深红阴影，与黑色轮胎形成强烈对比。'),
  item('wheels', 'mint', '薄荷绿轮毂', 120, '浅绿轮圈带冷白高光，适合深色车漆。'),
  item('body', 'canards', '前杠导流翼', 180, '前杠两侧各伸出两片红尖小翼，仅改变外观。'),
  item('body', 'diffuser', '后扩散器', 280, '车尾下方加装带红边的金属导流鳍，仅改变外观。'),
  item('tip', 'center', '中置尾嘴', 110, '车尾中央换上宽扁的镀铬尾嘴，不改声浪。'),
  item('tip', 'quad', '四出尾嘴', 320, '车尾左右各装一对圆形镀铬尾嘴，不改声浪。',
    '累计完成 2 场四车赛', p => p.group >= 2),
  item('engine', 'torque', '低转扭矩引擎', 300, '加速 +3.7%、极速 −1.5%、漂移 +1%，适合发夹弯出弯。'),
  item('engine', 'rev', '高转竞速引擎', 560, '极速 +3%、加速 −3%，长直道更占优势。',
    '累计获胜 3 场', p => p.wins >= 3),
  item('gears', 'overdrive', '高速超比齿组', 360, '极速 +2%、加速 −9%，适合少刹车的高速路段。',
    '完赛 2 条不同赛道', p => p.courses.length >= 2),
  item('tires', 'endurance', '耐力公路胎', 120, '极速 +0.8%、抓地 +1%、漂移 −2%，适合高速缓弯。'),
  item('tires', 'soft', '软配方抓地胎', 230, '抓地 +3.2%、漂移 −2%、极速 −1%，适合贴线过弯。'),
  item('chassis', 'stiff', '强化防倾底盘', 380, '抓地 +1.7%、漂移 −1%、极速 −0.6%。',
    '累计 2 场零撞墙完赛', p => p.clean >= 2),
  item('exhaust', 'rasp', '高频脉冲排气', 180, '高频脉冲清晰，声浪更有颗粒感，不改变性能。'),
  item('exhaust', 'smooth', '绵密低鸣排气', 120, '低频连贯柔和，收敛高音，不改变性能。'),
]
const rallySeries = [
  item('decal', 'stripe', '金色双线', 80, '两道金线配黑色描边，可与车漆搭配。'),
  item('decal', 'number', '竞赛号码贴', 100, '红边白底的 7 号圆贴，可与车漆搭配。'),
  item('decal', 'checker', '黑白方格贴', 120, '黑白相间的方格旗图案，可与车漆搭配。'),
  item('body', 'fog', '拉力雾灯套件', 160, '前杠加装一对琥珀色圆灯，仅改变外观。'),
  item('body', 'wide', '宽体轮拱', 260, '深灰轮拱配银色铆钉，仅改变外观。',
    '累计完赛 3 场', p => p.finishes >= 3),
  item('tip', 'twincenter', '中置双出尾嘴', 120, '车尾中央并排两只蓝边圆形尾嘴，不改声浪。'),
  item('engine', 'linear', '线性响应引擎', 280, '加速 +2%、漂移 +0.8%、极速 −0.4%，兼顾提速和漂移。'),
  item('gears', 'sprint', '发夹弯齿组', 180, '加速 +6%、漂移 +0.4%、极速 −1.6%，适合连续急弯。'),
  item('tires', 'radial', '街道运动胎', 100, '抓地 +1.4%、漂移 +0.8%、加速 −0.5%，适合混合跑法。'),
  item('tires', 'semislick', '半热熔胎', 300, '抓地 +3.1%、漂移 −1%、加速 −2.5%，适合高速贴线过弯。',
    '全程不撞墙完赛', p => p.clean >= 1),
  item('chassis', 'compliant', '柔韧山路悬挂', 160, '漂移 +3%、抓地 +0.5%、极速 −1.4%，适合多弯山路。'),
  item('chassis', 'quick', '快反底盘', 260, '漂移 +2.8%、抓地 −0.7%、极速 −0.5%。',
    '赢得 1 场比赛', p => p.wins >= 1),
  item('exhaust', 'metallic', '金属回响排气', 150, '尾音带明亮的金属共鸣，不改变性能。'),
  item('exhaust', 'dry', '干脆短鸣排气', 90, '声音干脆，尾音短促，不改变性能。'),
]
const nightSeries = [
  item('lights', 'warm', '暖黄灯组', 80, '琥珀色前灯，保留复古暖色调，不改变视野。'),
  item('lights', 'ice', '冰蓝灯组', 110, '冰蓝色前灯，适合冷色车漆，不改变视野。'),
  item('lights', 'neon', '紫光底灯', 240, '在车底点亮一抹紫光，不改变视野。',
    '累计完赛 2 场', p => p.finishes >= 2),
  item('lights', 'redtail', '红晶尾灯', 120, '车尾换上亮红色灯组，不改变视野。'),
  item('decal', 'bolt', '闪电斜纹', 90, '亮黄色闪电配橙色镶边，可与车漆搭配。'),
  item('decal', 'duotone', '蓝白赛道拉花', 120, '钴蓝与白色的不对称条纹，可与车漆搭配。'),
  item('body', 'duct', '通风机盖', 190, '机盖两侧加装深色百叶风口，仅改变外观。'),
  item('tip', 'stacked', '斜列双出尾嘴', 150, '两个镀铬圆形尾嘴高低错开，不改声浪。'),
  item('engine', 'midrange', '中转响应引擎', 310, '加速 +2.8%、极速 +0.6%、漂移 −1.2%。',
    '赢得 1 场比赛', p => p.wins >= 1),
  item('gears', 'hill', '中段密齿组', 215, '加速 +3.2%、极速 +0.3%、抓地 −0.8%。'),
  item('tires', 'allround', '山路两用胎', 120, '抓地 +1.2%、漂移 +2%、极速 −0.7%，适合连续弯。'),
  item('chassis', 'settled', '稳向底盘', 240, '抓地 +1.6%、极速 +0.4%、漂移 −2.4%。',
    '完赛 2 条不同赛道', p => p.courses.length >= 2),
  item('exhaust', 'touring', '巡航低音排气', 100, '低音柔和，适合长途巡航，不改变性能。'),
  item('exhaust', 'raw', '硬朗直通排气', 170, '高频泛音更突出，声浪硬朗，不改变性能。'),
]
export const NEW_EQUIPMENT_IDS = Object.freeze(nightSeries.map(part => part.id))

export const EQUIPMENT = Object.freeze([
  item('paint', 'jade', '翡翠绿车漆', 100, '深绿色车身，保留原有细节。',
    '完成首场比赛', p => p.finishes >= 1),
  item('wheels', 'ice', '冰蓝轮毂', 250, '冷色轮圈，搭配深色车漆更醒目。',
    '累计完赛 2 场', p => p.finishes >= 2),
  item('body', 'ducktail', '鸭尾扰流板', 450, '低矮上翘的尾翼，只改变外观。',
    '赢得 1 场比赛', p => p.wins >= 1),
  item('tip', 'titanium', '烧蓝钛尾嘴', 300, '烧蓝钛色尾嘴，只改变外观。',
    '完成 1 场四车赛', p => p.group >= 1),
  item('tires', 'touring', '山路胎', 400, '抓地 +1.8%、漂移 +1.4%、加速 −1.5%。',
    '完赛 2 条不同赛道', p => p.courses.length >= 2),
  item('chassis', 'balanced', '山路悬挂', 550, '抓地 +1.3%、漂移 +2%、极速 −1%。',
    '全程不撞墙完赛', p => p.clean >= 1),
  item('gears', 'mountain', '山路齿比', 800, '加速 +4.5%、极速 −0.8%。',
    '完赛 3 条不同赛道', p => p.courses.length >= 3),
  item('exhaust', 'deep', '低频排气', 500, '声浪更低沉，不改变性能。',
    '困难难度完赛', p => p.hard >= 1),
  ...legacyParts,
  ...expandedParts,
  ...mountainSeries,
  ...rallySeries,
  ...nightSeries,
])

const maxCredits = 9999999
const maxFinishes = 999999
const count = (value, limit) => Number.isSafeInteger(value) && value >= 0 ? Math.min(value, limit) : 0
const courseIds = COURSES.map(course => course.id)
const itemIds = EQUIPMENT.map(part => part.id)
function knownIds(raw, allowed) {
  if (!Array.isArray(raw)) return []
  return [...new Set(raw.filter(id => allowed.includes(id)))]
}

export function createProgress(raw) {
  const data = raw && typeof raw === 'object' && !Array.isArray(raw) ? { ...raw } : {}
  const finishes = count(data.finishes, maxFinishes)
  return {
    credits: count(data.credits, maxCredits),
    finishes,
    wins: count(data.wins, finishes),
    clean: count(data.clean, finishes),
    group: count(data.group, finishes),
    hard: count(data.hard, finishes),
    courses: knownIds(data.courses, courseIds).slice(0, finishes),
    owned: knownIds(data.owned, itemIds),
  }
}

export function equipmentStatus(progress, item) {
  const id = typeof item === 'string' ? item : item?.id
  const equipment = EQUIPMENT.find(entry => entry.id === id)
  if (!equipment) return 'locked'
  const p = createProgress(progress)
  if (p.owned.includes(id)) return 'owned'
  return equipment.unlock(p) ? 'available' : 'locked'
}

export function purchaseEquipment(raw, id) {
  const progress = createProgress(raw)
  const equipment = EQUIPMENT.find(entry => entry.id === id)
  if (!equipment) return { progress, status: 'invalid' }
  const status = equipmentStatus(progress, equipment)
  if (status !== 'available') return { progress, status }
  if (progress.credits < equipment.price) return { progress, status: 'insufficient' }
  progress.credits -= equipment.price
  progress.owned.push(id)
  return { progress, status: 'purchased' }
}

// Award a complete result only. The race controller calls this once at the
// finish line; display, pause, restart and garage changes are read-only.
export function settleRace(raw, result) {
  const progress = createProgress(raw)
  const { finish, place, mode, difficulty, course, perfect, hits } = result ?? {}
  const track = courseById(typeof course === 'string' ? course : course?.id)
  const field = mode === 'group' ? 4 : mode === 'duel' ? 2 : 0
  if (!Number.isFinite(finish) || finish <= 0 ||
      !Number.isInteger(place) || place < 1 || place > field ||
      !['easy', 'normal', 'hard'].includes(difficulty) ||
      !track || !Number.isInteger(perfect) || perfect < 0 || perfect > track.bends.length ||
      !Number.isSafeInteger(hits) || hits < 0) {
    return { progress, reward: 0, newUnlocks: [] }
  }

  const rankBonus = place === 1 ? 60 : mode === 'group' ? (field - place) * 15 : 0
  const difficultyBonus = difficulty === 'hard' ? 35 : difficulty === 'normal' ? 15 : 0
  const earned = 120 + rankBonus + difficultyBonus + Math.min(45, 3 * perfect) + (hits === 0 ? 20 : 0)
  const reward = Math.min(maxCredits - progress.credits, earned)
  const next = createProgress({
    credits: progress.credits + reward,
    finishes: progress.finishes + 1,
    wins: progress.wins + Number(place === 1),
    clean: progress.clean + Number(hits === 0),
    group: progress.group + Number(mode === 'group'),
    hard: progress.hard + Number(difficulty === 'hard'),
    courses: [...progress.courses, track.id],
    owned: progress.owned,
  })
  const newUnlocks = EQUIPMENT.filter(part =>
    !progress.owned.includes(part.id) && !part.unlock(progress) && part.unlock(next))
  return { progress: next, reward, newUnlocks }
}
