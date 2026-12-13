import { readFile, readdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
import test from 'node:test'

test('one entry, packaged assets only, external classic JS', async () => {
  const root = new URL('../dist-minitool/', import.meta.url)
  const files = await readdir(root, { recursive: true })
  assert.deepEqual(
    files.filter((f) => f.endsWith('.html')),
    ['index.html'],
  )
  const read = (f) => readFile(new URL(f, root), 'utf8')
  const [page, script, css] = await Promise.all(['index.html', 'app.js', 'style.css'].map(read))
  assert.ok(/<script defer src="\.\/app\.js"><\/script>/.test(page))
  assert.deepEqual([...page.matchAll(/<link rel="stylesheet" href="([^"]+)">/g)].map((match) => match[1]), ['./style.css'])
  assert.doesNotMatch(page, / on\w+=|<iframe|javascript:|type="module"/i)
  assert.doesNotMatch(
    script,
    /\b(fetch|eval|import)\(|new Function|WebAssembly|XMLHttpRequest|localStorage|sessionStorage|WebSocket/,
  )
  assert.doesNotMatch(css + page, /https?:\/\//)
  assert.match(script, /data:image\/png;base64/)
  assert.ok(files.includes('art/logo.png'))
  assert.equal(files.filter((file) => /^art[\\/]drivers[\\/][^\\/]+\.png$/.test(file)).length, 12)
  assert.equal(files.filter((file) => /^art[\\/]drivers[\\/]expressions[\\/].+\.png$/.test(file)).length, 36)
  assert.equal(files.filter((file) => /^art[\\/]drivers[\\/]racing[\\/].+\.png$/.test(file)).length, 48)
})
