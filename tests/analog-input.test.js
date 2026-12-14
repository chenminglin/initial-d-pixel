import { test } from 'node:test'
import assert from 'node:assert/strict'
import { horizontalStrength } from '../src/input.js'

test('stick has a center dead zone, then a proportional response to horizontal travel', () => {
  assert.equal(horizontalStrength(0, 50), 0)
  assert.equal(horizontalStrength(-4, 50), 0)
  assert.ok(horizontalStrength(5, 50) > 0)
  assert.ok(horizontalStrength(12.5, 50) > 0.15 && horizontalStrength(12.5, 50) < 0.24)
  assert.ok(horizontalStrength(25, 50) > 0.42 && horizontalStrength(25, 50) < 0.5)
  assert.equal(horizontalStrength(12.5, 50), -horizontalStrength(-12.5, 50))
  assert.equal(horizontalStrength(50, 50), 1)
  assert.equal(horizontalStrength(-250, 50), -1)
  assert.equal(horizontalStrength(Infinity, 50), 0)
  assert.equal(horizontalStrength(10, 0), 0)
})
