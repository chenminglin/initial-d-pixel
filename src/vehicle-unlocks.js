import { VEHICLES } from './vehicles.js'

export const STARTER_IDS = Object.freeze(['ae86', 'fc3s', 'fd3s', 's13'])
const goals = new Map([
  ['eg6', ['首次完赛', p => p.finishes >= 1]],
  ['sileighty', ['跑完 2 条赛道或完赛 3 场', p => p.courses?.length >= 2 || p.finishes >= 3]],
  ['evo3', ['四车赛完赛或完赛 5 场', p => p.group >= 1 || p.finishes >= 5]],
  ['r32', ['赢 2 场或完赛 6 场', p => p.wins >= 2 || p.finishes >= 6]],
  ['sw20', ['零撞墙完赛或完赛 7 场', p => p.clean >= 1 || p.finishes >= 7]],
  ['ea11r', ['跑完 3 条赛道或完赛 8 场', p => p.courses?.length >= 3 || p.finishes >= 8]],
  ['ap1', ['困难完赛或完赛 9 场', p => p.hard >= 1 || p.finishes >= 9]],
  ['gc8', ['赢 4 场或完赛 10 场', p => p.wins >= 4 || p.finishes >= 10]],
  ['levin', ['完赛 2 场', p => p.finishes >= 2]],
  ['ek9', ['赢 1 场或完赛 4 场', p => p.wins >= 1 || p.finishes >= 4]],
  ['evo4', ['四车赛完赛 2 场或完赛 7 场', p => p.group >= 2 || p.finishes >= 7]],
  ['sxe10', ['零撞墙完赛 2 场或完赛 9 场', p => p.clean >= 2 || p.finishes >= 9]],
])

export function unlockCondition(id) {
  return goals.get(id)?.[0] || ''
}
export function vehicleUnlocked(id, progress) {
  return STARTER_IDS.includes(id) || Boolean(goals.get(id)?.[1](progress || {}))
}
export function newVehicleUnlocks(before, after) {
  return VEHICLES.filter(({ id }) => !vehicleUnlocked(id, before) && vehicleUnlocked(id, after))
}

// The AI roster has no unlock gate. Swapping only works when the resulting
// player car would be unlocked too; selecting the current player as a rival
// is otherwise not a valid different opponent.
export function canPickVehicle(id, side, match, progress) {
  return side === 'player'
    ? vehicleUnlocked(id, progress)
    : id !== match.player || vehicleUnlocked(match.rival, progress)
}
