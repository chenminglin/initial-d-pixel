import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { VEHICLES } from '../src/vehicles.js'

test('each driver has four unique separate RGBA racing portraits', async () => {
  const digests = new Set()
  for (const vehicle of VEHICLES) {
    for (const emotion of ['neutral', 'drift', 'cheer', 'shock']) {
      const url = new URL('../public/art/drivers/racing/' + vehicle.id + '-' + emotion + '.png', import.meta.url)
      const data = await readFile(url)
      assert.equal(data.toString('ascii', 12, 16), 'IHDR')
      assert.equal(data.readUInt32BE(16), 192)
      assert.equal(data.readUInt32BE(20), 192)
      assert.equal(data.readUInt8(25), 6, vehicle.id + ' must have an RGBA channel')
      digests.add(createHash('sha256').update(data).digest('hex'))
    }
  }
  assert.equal(digests.size, VEHICLES.length * 4)
})
