import { COURSES, courseById } from './course.js'

// Purchases are permanent and shared by all vehicles. Milestones only open
// the shop listing; they never spend points or replace a car's saved setup.
function item(slot, option, name, category, price, description, requirement, unlock) {
  return Object.freeze({ id: slot + ':' + option, slot, option, name, category, price, description, requirement, unlock })
}

export const EQUIPMENT = Object.freeze([
  item('paint', 'jade', '翡翠绿车漆', 'appearance', 100, '深绿色车身，保留原有细节。',
    '完成首场比赛', p => p.finishes >= 1),
  item('wheels', 'ice', '冰蓝轮毂', 'appearance', 250, '冷色轮圈，搭配深色车漆更醒目。',
    '累计完赛 2 场', p => p.finishes >= 2),
  item('body', 'ducktail', '鸭尾扰流板', 'appearance', 450, '低矮上翘的尾翼，只改变外观。',
    '赢得 1 场比赛', p => p.wins >= 1),
  item('tip', 'titanium', '烧蓝钛尾嘴', 'appearance', 300, '烧蓝钛色尾嘴，只改变外观。',
    '完成 1 场四车赛', p => p.group >= 1),
  item('tires', 'touring', '山路胎', 'performance', 400, '抓地 +1.8%、漂移 +1.4%、加速 −1.5%。',
    '完赛 2 条不同赛道', p => p.courses.length >= 2),
  item('chassis', 'balanced', '山路悬挂', 'performance', 550, '抓地 +1.3%、漂移 +2%、极速 −1%。',
    '全程不撞墙完赛', p => p.clean >= 1),
  item('gears', 'mountain', '山路齿比', 'performance', 800, '加速 +4.5%、极速 −0.8%。',
    '完赛 3 条不同赛道', p => p.courses.length >= 3),
  item('exhaust', 'deep', '低频排气', 'performance', 500, '声浪更低沉，不改变性能。',
    '困难难度完赛', p => p.hard >= 1),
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
