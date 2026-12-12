import { build, transform } from 'esbuild'
import { cp, readdir, mkdir, readFile, writeFile, rm } from 'node:fs/promises'
const dir = 'dist-minitool'
const target = ['es2017', 'chrome61']
await rm(dir, { force: true, recursive: true })
await mkdir(dir)
await cp('public', dir, { recursive: true })
// These tiny textures require pixel readback. Keep them origin-clean under file://.
const stacks = {}
for (const file of await readdir(dir + '/art')) {
  if (!/^(snow|sun)[0-3]?\.png$/.test(file)) continue
  const path = dir + '/art/' + file
  stacks[file.slice(0, -4)] = 'data:image/png;base64,' + (await readFile(path)).toString('base64')
  await rm(path)
}
await build({
  define: { __STACKS__: JSON.stringify(stacks) },
  entryPoints: ['src/main.js'],
  bundle: true,
  minify: true,
  target,
  format: 'iife',
  outfile: dir + '/app.js',
})
const css = await transform(await readFile('src/style.css', 'utf8'), {
  loader: 'css',
  minify: true,
  target,
})
await writeFile(dir + '/style.css', css.code)
const html = (await readFile('index.html', 'utf8'))
  .replace('./src/style.css', './style.css')
  .replace('type="module" src="./src/main.js"', 'defer src="./app.js"')
await writeFile(dir + '/index.html', html)
