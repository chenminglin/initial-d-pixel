import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { inflateSync } from 'node:zlib'
import { EQUIPMENT } from '../src/garage-economy.js'
import { shopArtIds, columns, rows } from '../src/equipment-art.js'

test('every shop product has one mapped cell in the shared pixel atlas', () => {
  assert.deepEqual([...shopArtIds], EQUIPMENT.map(x => x.id).sort())
  assert.equal(new Set(shopArtIds).size, EQUIPMENT.length)
  assert.equal(rows, Math.ceil(shopArtIds.length / columns))
})

test('shop atlas contains distinct nonempty RGBA sprites without smoothing', () => {
  const png = readFileSync(new URL('../public/art/shop-parts.png', import.meta.url))
  const w = png.readUInt32BE(16), h = png.readUInt32BE(20)
  assert.equal(w, 44 * columns)
  assert.equal(h, 30 * rows)
  assert.equal(png[24], 8)
  assert.equal(png[25], 6)
  const idat = []
  for (let offset = 8; offset < png.length;) {
    const size = png.readUInt32BE(offset)
    if (png.toString('ascii', offset + 4, offset + 8) === 'IDAT') {
      idat.push(png.subarray(offset + 8, offset + 8 + size))
    }
    offset += size + 12
  }
  const pixels = Buffer.alloc(w*h*4)
  const raw = inflateSync(Buffer.concat(idat))
  const stride = w*4
  const paeth = (a,b,c) => {
    const p = a+b-c, pa = Math.abs(p-a), pb = Math.abs(p-b), pc = Math.abs(p-c)
    return pa <= pb && pa <= pc ? a : pb <= pc ? b : c
  }
  for (let y = 0; y < h; y++) {
    const filter = raw[y*(stride+1)]
    for (let x = 0; x < stride; x++) {
      const i = y*stride+x
      const left = x >= 4 ? pixels[i-4] : 0
      const above = y > 0 ? pixels[i-stride] : 0
      const upperLeft = y > 0 && x >= 4 ? pixels[i-stride-4] : 0
      const bias = [0,left,above,(left+above)>>1,paeth(left,above,upperLeft)][filter]
      pixels[i] = raw[y*(stride+1)+x+1] + bias
    }
  }
  const cells = new Set()
  for (const [i,id] of shopArtIds.entries()) {
    const x0 = i%columns*44, y0 = Math.floor(i/columns)*30
    const rgba = []
    let solid = 0
    for (let y = 0; y < 30; y++) for (let x = 0; x < 44; x++) {
      const off = (w*(y+y0)+x+x0)*4
      const alpha = pixels[off+3]
      if (alpha === 255) solid++
      assert.ok([0,105,135,255].includes(alpha), id)
      if (!x || !y || x === 43 || y === 29) assert.equal(alpha,0,id)
      rgba.push(pixels.readUInt32BE(off))
    }
    assert.ok(solid > 110, id)
    cells.add(rgba.join(','))
  }
  assert.equal(cells.size, EQUIPMENT.length)
})
