import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { pathToFileURL } from 'node:url'

const browser = await chromium.launch(process.env.CHROMIUM_BIN ? { executablePath: process.env.CHROMIUM_BIN } : {})
try {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true,
    reducedMotion: 'reduce', offline: true,
  })
  page.setDefaultTimeout(12000)
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  await page.addInitScript(() => {
    window.nodesForTest = []
    const create = AudioContext.prototype.createBiquadFilter
    AudioContext.prototype.createBiquadFilter = function () {
      const node = create.call(this)
      window.nodesForTest.push(node)
      return node
    }
  })
  const url = pathToFileURL('dist-minitool/index.html').href
  const click = id => page.locator('#' + id).tap()
  const screen = () => page.locator('[data-garage-step]:visible').getAttribute('data-garage-step')
  const slot = key => page.locator('[data-tune-slot="' + key + '"]')
  const snapshot = selector => page.locator(selector).evaluate(canvas => canvas.toDataURL())
  const enterDrivers = async () => {
    await click('start')
    await click('garage-next')
    await click('garage-next')
  }
  const leaveRace = async () => {
    await click('pause')
    await click('back')
  }
  await page.goto(url)
  // Isolated catalogue fixture: simulate previously earned credits, not ownership.
  await page.locator('#start:enabled').waitFor()
  await page.evaluate(() => new Promise((resolve, reject) => {
    const open = indexedDB.open('akina-workshop', 1)
    open.onupgradeneeded = () => open.result.createObjectStore('profiles')
    open.onerror = () => reject(open.error)
    open.onsuccess = () => {
      const db = open.result
      const tx = db.transaction('profiles', 'readwrite')
      tx.objectStore('profiles').put({ version: 2, progress: { credits: 1500 } }, 'akina.tunes.v1')
      tx.oncomplete = () => { db.close(); resolve() }
      tx.onerror = () => { db.close(); reject(tx.error) }
    }
  }))
  await page.reload()
  await enterDrivers()
  await click('garage-tune')
  assert.ok(await slot('paint').locator('option[value="crimson"]').isDisabled())
  await click('garage-back')
  await click('garage-shop')
  for (const [category, parts] of [
    ['appearance', ['paint:crimson', 'wheels:bronze', 'body:special']],
    ['sound', ['tip:dual', 'exhaust:race']],
    ['drive', ['gears:short']],
    ['handling', ['tires:drift']],
  ]) {
    await click('shop-' + category)
    for (const item of parts) {
      const buy = page.locator('[data-buy="' + item + '"]')
      await buy.tap()
      await page.locator('[data-equipment="' + item + '"][data-status="owned"]').waitFor()
    }
  }
  await click('garage-back')
  await click('garage-start')
  const stockTrack = await snapshot('#world')
  await leaveRace()

  await enterDrivers()
  await click('garage-tune')
  assert.equal(await screen(), 'tuning')
  assert.equal(await page.locator('#tune-car-name').innerText(), 'AE86')
  const stockPreview = await snapshot('#tune-preview')
  await slot('paint').selectOption('crimson')
  await slot('wheels').selectOption('bronze')
  await slot('body').selectOption('special')
  await slot('tip').selectOption('dual')
  assert.notEqual(await snapshot('#tune-preview'), stockPreview, 'appearance changes the real preview sprite')
  await page.screenshot({ path: 'checks/tuning-appearance-phone.png' })

  await click('tune-performance')
  await click('tune-listen')
  await page.waitForFunction(() => nodesForTest[0]?.frequency.value > 375 && nodesForTest[0]?.frequency.value < 385)
  await click('tune-listen')
  await slot('exhaust').selectOption('race')
  await click('tune-listen')
  await page.waitForFunction(() => nodesForTest[0]?.frequency.value > 550)
  await click('tune-listen')
  await click('tune-save')
  await page.locator('[data-garage-step="drivers"]').waitFor()
  assert.equal(await screen(), 'drivers')
  await click('garage-start')
  assert.equal(await page.locator('#game').getAttribute('data-tuning'), 'stock')
  assert.notEqual(await snapshot('#world'), stockTrack, 'committed appearance changes the real race render')
  await leaveRace()

  await enterDrivers()
  await click('garage-tune')
  assert.equal(await slot('paint').inputValue(), 'crimson')
  await click('tune-performance')
  await slot('gears').selectOption('short')
  await slot('tires').selectOption('drift')
  assert.match(await page.locator('#tune-stats [data-tune-stat="acceleration"]').innerText(), /\+[1-9]/)
  await page.screenshot({ path: 'checks/tuning-performance-phone.png' })
  await click('tune-save')
  await page.locator('[data-garage-step="drivers"]').waitFor()
  await page.reload()
  await enterDrivers()
  await click('garage-tune')
  assert.equal(await slot('paint').inputValue(), 'crimson', 'browser save survived reload')
  await click('tune-performance')
  assert.equal(await slot('gears').inputValue(), 'short')
  await click('tune-reset')
  assert.equal(await slot('gears').inputValue(), 'stock')
  await click('garage-back')
  assert.equal(await screen(), 'drivers')
  await click('garage-tune')
  await click('tune-performance')
  assert.equal(await slot('gears').inputValue(), 'short', 'reset was not saved')
  await click('garage-back')
  await page.evaluate(() => {
    let frame = 0, time = performance.now()
    const callbacks = new Map()
    window.requestAnimationFrame = fn => (callbacks.set(++frame, fn), frame)
    window.cancelAnimationFrame = id => callbacks.delete(id)
    window.runToFinish = () => {
      for (let i = 0; i < 1400 && document.querySelector('#game').dataset.mode !== 'finish'; i++) {
        const pending = [...callbacks.values()]
        callbacks.clear()
        time += 125
        pending.forEach(fn => fn(time))
      }
    }
  })
  await click('garage-start')
  assert.equal(await page.locator('#game').getAttribute('data-tuning'), 'modified')
  await page.evaluate(() => window.runToFinish())
  assert.match(await page.locator('#report').innerText(), /秋名山改装纪录/)
  assert.doesNotMatch(await page.locator('#report').innerText(), /秋名山纪录/)
  await click('back')
  await enterDrivers()
  await page.locator('.garage-car[data-vehicle="s13"]').tap()
  await click('garage-tune')
  assert.equal(await page.locator('#tune-car-name').innerText(), 'S13')
  assert.equal(await slot('paint').inputValue(), 'stock', 'vehicle saves are independent')
  assert.deepEqual(errors, [])
  console.log('Workshop: real visual changes in preview and race, audio audition, tuning classification, cancel, persistence')
} finally {
  await browser.close()
}
