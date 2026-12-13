import { chromium } from 'playwright'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'

const browser = await chromium.launch(process.env.CHROMIUM_BIN ? { executablePath: process.env.CHROMIUM_BIN } : {})
try {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    offline: true,
  })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.setDefaultTimeout(18000)
  await page.goto(pathToFileURL('dist-minitool/index.html').href)
  await page.tap('#start')
  await page.tap('#garage-start')
  await page.waitForSelector('#game[data-mode=playing]')
  await page.evaluate(() => {
    let last = 0
    window.framesMs = []
    function measure(t) {
      if (last) window.framesMs.push(t - last)
      last = t
      requestAnimationFrame(measure)
    }
    requestAnimationFrame(measure)
  })
  const session = await page.context().newCDPSession(page)
  const point = async (id, selector) => {
    const box = await page.locator(selector).boundingBox()
    return { id, x: box.x + box.width / 2, y: box.y + box.height / 2 }
  }
  const left = await point(1, '#left'),
    right = await point(1, '#right'),
    drift = await point(2, '#drift')
  const touch = (type, ...touchPoints) => session.send('Input.dispatchTouchEvent', { type, touchPoints })
  await touch('touchStart', left)
  await page.waitForSelector('#left.held')
  await touch('touchMove', right)
  await page.waitForSelector('#right.held')
  await touch('touchEnd')
  await page.waitForSelector('#call.now[data-dir=left]')
  await touch('touchStart', left, drift)
  await page.waitForSelector('#left.held')
  await page.waitForSelector('#drift.held')
  await page.waitForTimeout(560)
  const capture = page.screenshot({ path: 'checks/drift.png' })
  await page.waitForSelector('#call.now #guide:text("松开")')
  await touch('touchEnd')
  await capture
  await page.waitForSelector('#signal:text("PERFECT"),#signal:text("GREAT")', { timeout: 2000 })
  assert.equal(await page.locator('#control .held').count(), 0)
  const frames = await page.evaluate(() => window.framesMs)
  frames.sort((a, b) => a - b)
  console.log('Two-finger drift OK, Chromium rAF p95 (ms)', frames[Math.floor(frames.length * 0.95)])
  await page.tap('#pause')
  await page.tap('#continue')
  await page.keyboard.press('v')
  assert.equal(await page.locator('#game').getAttribute('data-view'), 'up')
  await page.setViewportSize({ width: 1280, height: 760 })
  const button = await point(1, '#drift')
  await page.mouse.move(button.x, button.y)
  await page.waitForSelector('#call.now[data-dir=left]')
  await page.keyboard.down('a')
  await page.mouse.down()
  await page.waitForTimeout(780)
  const desktop = page.screenshot({ path: 'checks/desktop-race.png' })
  await page.waitForSelector('#call.now #guide:text("松开")')
  await page.mouse.up()
  await page.keyboard.up('a')
  await desktop
  await page.waitForSelector('#signal:text("PERFECT"),#signal:text("GREAT")', { timeout: 2000 })
  console.log('Switch view and mouse + keyboard OK')
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
