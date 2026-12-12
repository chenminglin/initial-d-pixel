import { chromium } from 'playwright'
const b = await chromium.launch()
const p = await b.newPage()
p.on('pageerror', console.log)
await p.goto('http://127.0.0.1:52731')
await p.waitForTimeout(500)
for (const [width, height] of [
  [390, 844],
  [1280, 760],
]) {
  await p.setViewportSize({ width, height })
  await p.waitForTimeout(250)
  await p.screenshot({ path: 'checks/start' + width + '.png' })
}
await b.close()
