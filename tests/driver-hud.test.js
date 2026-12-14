import assert from 'node:assert/strict'
import test from 'node:test'
import { DriverHUD } from '../src/driver-hud.js'

function testHud() {
  const hud = Object.create(DriverHUD.prototype)
  const card = () => ({
    state: 'neutral',
    driver: 'Driver',
    el: { hidden: false, dataset: { state: 'neutral' } },
    role: { textContent: '' },
  })
  Object.assign(hud, {
    race: {},
    finish: {},
    player: card(),
    rival: card(),
    resultPlayer: card(),
    resultRival: card(),
    draw() {},
  })
  return hud
}

test('1v1 rival reacts only to real AI events and resets at the countdown', () => {
  const hud = testHud()
  const race = { time: 3, impact: 0, drifting: true, bot: { drifting: false, pad: 0 } }
  hud.update(race, 'playing')
  assert.equal(hud.player.state, 'drift')
  assert.equal(hud.rival.state, 'neutral')
  race.bot.drifting = true
  hud.update(race, 'playing')
  assert.equal(hud.rival.state, 'drift')
  race.bot.pad = 1
  hud.update(race, 'playing')
  assert.equal(hud.rival.state, 'drift')
  race.bot.drifting = false
  race.impact = 1
  hud.update(race, 'playing')
  assert.equal(hud.player.state, 'shock')
  assert.equal(hud.rival.state, 'cheer')
  hud.update(race, 'count')
  assert.equal(hud.rival.state, 'neutral')
  assert.equal(hud.player.state, 'neutral')
})

test('1v1 result reflects whether the rival won or lost', () => {
  const hud = testHud()
  hud.results(true)
  assert.equal(hud.resultPlayer.state, 'cheer')
  assert.equal(hud.resultRival.state, 'shock')
  hud.results(false)
  assert.equal(hud.resultPlayer.state, 'shock')
  assert.equal(hud.resultRival.state, 'cheer')
})

test('with a multiplayer standings rail, opponents stay static while player reacts', () => {
  const hud = testHud()
  hud.rival.el.hidden = true
  hud.standings = new Map([
    ['rival-1', { state: 'neutral' }],
    ['rival-2', { state: 'neutral' }],
  ])
  hud.update({ time: 3, nitro: 1, bot: { drifting: true, pad: 1 } }, 'playing')
  assert.equal(hud.player.state, 'cheer')
  assert.equal(hud.rival.state, 'neutral')
  assert.ok([...hud.standings.values()].every((card) => card.state === 'neutral'))
  hud.results(false)
  assert.equal(hud.resultRival.state, 'neutral')
})
