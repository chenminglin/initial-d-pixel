import { build, transform } from 'esbuild'
import { cp, readdir, mkdir, readFile, writeFile, rm } from 'node:fs/promises'
import { resolve } from 'node:path'
const dir = 'dist-minitool'
const target = ['es2017', 'chrome61']
await rm(dir, { force: true, recursive: true })
await mkdir(dir)
// Current races load the separate driving portraits. Keep the old
// expressions as source art, but leave them out of the downloadable game.
await cp('public', dir, {
  recursive: true,
  filter: (source) => resolve(source) !== resolve('public/art/drivers/expressions'),
})
// These tiny textures require pixel readback. Keep them origin-clean under file://.
const stacks = {}
for (const file of await readdir(dir + '/art')) {
  const path = dir + '/art/' + file
  if (/^(?:snow|sun[0-3]?)\.png$/.test(file)) {
    await rm(path) // retired racing sprites; keep the separate home grid backgrounds
    continue
  }
  if (!/^(?:snow[0-3]|vehicle-[a-z0-9-]+)\.png$/.test(file)) continue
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
const styleFiles = ['style.css', 'arcade-home.css', 'arcade-garage.css', 'arcade-race.css', 'arcade-tuning.css', 'arcade-audio.css', 'arcade-shop.css', 'arcade-night-run.css']
const styles = await Promise.all(styleFiles.map((file) => readFile('src/' + file, 'utf8')))
const css = await transform(styles.join('\n'), {
  loader: 'css',
  minify: true,
  target,
})
await writeFile(dir + '/style.css', css.code)
const html = (await readFile('index.html', 'utf8'))
  .replace('./src/style.css', './style.css')
  .replace(/^ *<link rel="stylesheet" href="\.\/src\/arcade-[a-z-]+\.css">\r?\n/gm, '')
  .replace('type="module" src="./src/main.js"', 'defer src="./app.js"')
await writeFile(dir + '/index.html', html)
