import test from 'node:test'
import assert from 'node:assert/strict'
import { EQUIPMENT } from '../src/garage-economy.js'
import { productArt } from '../src/equipment-art.js'
import { paints, alloys } from '../src/part-palette.js'

test('each shop part has distinct scalable art with valid geometry', () => {
  const art = EQUIPMENT.map(productArt)
  assert.equal(new Set(art).size, EQUIPMENT.length)
  for (const svg of art) {
    assert.match(svg, /viewBox="0 0 64 48"/)
    assert.match(svg, /aria-hidden="true"/)
    assert.doesNotMatch(svg, /undefined|NaN|href=|<image|L-/)
  }
})

test('paint and wheel finishes use the colors of the installed parts', () => {
  const css = rgb => '#' + rgb.toString(16).padStart(6, '0')
  for (const [option, rgb] of Object.entries(paints)) {
    assert.ok(productArt({slot:'paint', option}).includes(css(rgb)), option)
  }
  for (const [option, [rgb]] of Object.entries(alloys)) {
    assert.ok(productArt({slot:'wheels', option}).includes(css(rgb)), option)
  }
})
