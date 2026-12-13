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
  await page.tap('#garage-next')
  await page.tap('#garage-next')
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
  const center = await point(1, '#steering')
  const travel = await page.locator('#steering').evaluate(el =>
    parseFloat(getComputedStyle(el).getPropertyValue('--steering-travel')))
  const offset = (fraction) => ({ ...center, x: center.x + travel * fraction })
  const left = offset(-1), right = offset(1), drift = await point(2, '#drift')
  const touch = (type, ...touchPoints) => session.send('Input.dispatchTouchEvent', { type, touchPoints })
  const axis = async () => Number(await page.locator('#steering').getAttribute('aria-valuenow'))
  const waitAxis = (min, max = min) => page.waitForFunction(([min, max]) => {
    const n = Number(document.querySelector('#steering').getAttribute('aria-valuenow'))
    return n >= min && n <= max
  }, [min, max])
  await touch('touchStart', center)
  await page.waitForSelector('#steering.held')
  await touch('touchMove', offset(0.04))
  assert.equal(await axis(), 0)
  await touch('touchMove', offset(0.32))
  await waitAxis(22, 30)
  const smallThumb = await point(1, '#steering .steering-thumb')
  await touch('touchMove', offset(0.64))
  await waitAxis(56, 65)
  await touch('touchMove', right)
  await waitAxis(100)
  const fullThumb = await point(1, '#steering .steering-thumb')
  assert.ok(fullThumb.x - smallThumb.x > travel * 0.45, 'thumb visibly travels with steer strength')
  await touch('touchMove', offset(-1.45))
  await waitAxis(-100) // Pointer capture continues tracking past the rail.
  await touch('touchEnd')
  await waitAxis(0)
  await touch('touchStart', right)
  await waitAxis(100)
  await touch('touchCancel')
  await waitAxis(0)
  await page.waitForSelector('#call.now[data-dir=left]')
  await touch('touchStart', left, drift)
  await page.waitForSelector('#steering.held')
  await page.waitForSelector('#drift.held')
  await waitAxis(-100)
  await touch('touchMove', offset(-0.62), drift)
  await waitAxis(-65, -55)
  assert.ok(await page.locator('#drift.held').isVisible(), 'moving the stick does not lift drift')
  await touch('touchMove', left, drift)
  await waitAxis(-100)
  await page.waitForTimeout(560)
  const capture = page.screenshot({ path: 'checks/drift.png' })
  await touch('touchEnd')
  await capture
  await page.waitForSelector('#signal:text("漂移小喷")', { timeout: 2000 })
  assert.equal(await page.locator('#control .held').count(), 0)
  assert.equal(await axis(), 0)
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
  await waitAxis(-100)
  await page.mouse.down()
  await page.waitForTimeout(780)
  const desktop = page.screenshot({ path: 'checks/desktop-race.png' })
  await page.mouse.up()
  await page.keyboard.up('a')
  await waitAxis(0)
  await desktop
  await page.waitForSelector('#signal:text("漂移小喷")', { timeout: 2000 })
  console.log('Switch view and mouse + keyboard OK')
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
