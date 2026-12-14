import assert from 'node:assert/strict'
import test from 'node:test'
import { Garage } from '../src/garage.js'

function fixture(cardLeft) {
  // The inner viewport is [42, 322]; the card is 90 pixels wide.
  const roster = Object.seal({
    clientLeft: 2, clientWidth: 280, scrollLeft: 180, scrollTop: 0,
    getBoundingClientRect: () => ({ left: 40 }),
  })
  const card = Object.freeze({
    getBoundingClientRect() {
      const left = cardLeft + 180 - roster.scrollLeft
      return { left, right: left + 90 }
    },
    scrollIntoView: () => assert.fail('must not scroll ancestor panels'),
  })
  const root = Object.freeze({ scrollTop: 14, scrollLeft: 0 })
  return { root, roster, buttons: [card], selection: 0 }
}

test('driver rail reveals either clipped edge without shifting the poster or an already visible card', () => {
  for (const left of [11.5, 42, 155, 232, 266.5]) {
    const garage = fixture(left)
    Garage.prototype.revealSelection.call(garage)
    const rect = garage.buttons[0].getBoundingClientRect()
    assert.ok(rect.left >= 42 && rect.right <= 322)
    if (left >= 42 && left <= 232) assert.equal(garage.roster.scrollLeft, 180)
    assert.equal(garage.roster.scrollTop, 0)
    assert.equal(garage.root.scrollTop, 14)
    const position = garage.roster.scrollLeft
    Garage.prototype.revealSelection.call(garage)
    assert.equal(garage.roster.scrollLeft, position)
  }
})

test('hidden driver rail or missing selection leaves the scroll position alone', () => {
  const garage = fixture(400)
  garage.selection = -1
  Garage.prototype.revealSelection.call(garage)
  assert.equal(garage.roster.scrollLeft, 180)
  garage.selection = 0
  garage.roster.clientWidth = 0
  Garage.prototype.revealSelection.call(garage)
  assert.equal(garage.roster.scrollLeft, 180)
})

test('up and down stay within a column, skip locked cards and never move a parent', () => {
  const garage = {
    root: { hidden: false }, step: 'drivers', selection: 2,
    roster: { contains: () => true },
    buttons: Array.from({ length: 4 }, (_, i) => ({ click() { garage.selection = i } })),
  }
  const press = key => {
    let stopped = false, prevented = false
    Garage.prototype.keydown.call(garage, {
      key, stopPropagation() { stopped = true }, preventDefault() { prevented = true },
    })
    assert.ok(stopped && prevented)
  }
  press('ArrowUp')
  assert.equal(garage.selection, 2)
  garage.buttons[3].disabled = true
  press('ArrowDown')
  assert.equal(garage.selection, 2)
  garage.buttons[3].disabled = false
  press('ArrowDown')
  assert.equal(garage.selection, 3)
  press('ArrowUp')
  assert.equal(garage.selection, 2)
})
