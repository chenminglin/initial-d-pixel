import assert from 'node:assert/strict'
import { chromium, webkit } from 'playwright'
import { existsSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { homedir } from 'node:os'

const localWebkit = homedir() + '/Library/Caches/ms-playwright/webkit-2336/pw_run.sh'
const chromiumOnly = process.env.CHROMIUM_ONLY
for (const engine of process.env.WEBKIT_ONLY ? [webkit] : chromiumOnly ? [chromium] : [chromium, webkit]) {
  const name = engine.name()
  const browser = await engine.launch(
    engine === webkit && !existsSync(webkit.executablePath()) && existsSync(localWebkit)
      ? { executablePath: localWebkit }
      : engine === chromium && process.env.CHROMIUM_BIN
      ? { executablePath: process.env.CHROMIUM_BIN }
      : {},
  )
  try {
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
      offline: engine === chromium,
    })
    const errors = []
    page.on('pageerror', (e) => {
      console.error(e)
      errors.push(e.message)
    })
    page.on('console', (m) => {
      if (m.type() === 'error') console.error(m.text())
    })
    page.on('request', (r) => {
      if (!r.url().startsWith('file:')) errors.push(r.url())
    })
    // Advance a controlled rendering clock, without changing game code or grading.
    await page.addInitScript((mock) => {
      let frame = 0,
        t = 100,
        calls = new Map()
      window.requestAnimationFrame = (cb) => {
        calls.set(++frame, cb)
        return frame
      }
      window.cancelAnimationFrame = (id) => calls.delete(id)
      window.step = (dt = 125) => {
        t += dt
        const batch = [...calls.values()]
        calls.clear()
        if (batch.length > 1) throw Error('duplicate frame')
        for (const f of batch) f(t)
      }
      if (mock)
        window.xhs = {
          launchOptions: { miniToolEnv: { buildVersion: '9550001' } },
          miniTool: {
            getWindowInfo: async () => ({
              safeArea: { top: 24 },
              menuButtons: { capsule: { width: 94, bottom: 52 } },
            }),
            getStorage: async () => ({ data: '' }),
            setStorage: async ({ data }) => {
              window.stored = JSON.parse(data)
              return { errMsg: 'setStorage:ok' }
            },
          },
        }
    }, engine === webkit)
    await page.goto(pathToFileURL('dist-minitool/index.html').href)
    await page.waitForFunction(() => !document.querySelector('#start').disabled, null, {
      polling: 25,
      timeout: 5000,
    })
    const click = (id) => page.evaluate((id) => document.getElementById(id).click(), id)
    const mode = () => page.locator('main').getAttribute('data-mode')
    const shot = (id) => page.screenshot({ path: 'checks/' + name + '-' + id + '.png', timeout: 5000 })
    await page.evaluate(() => window.step())
    await shot('home')
    for (const [width, height] of [[320, 568], [740, 360], [568, 320]]) {
      await page.setViewportSize({ width, height })
      const [title, start, action] = await Promise.all(['#home h1', '#start', '#home .actions']
        .map(selector => page.locator(selector).boundingBox()))
      assert.ok(title.y + title.height + 6 < action.y, 'title and menu do not overlap')
      assert.ok(start.height >= 44 && start.x >= 0 && start.x + start.width <= width)
      assert.ok(action.y + action.height <= height, 'entry menu fits without scrolling')
      await shot('home-' + width)
    }
    await page.setViewportSize({ width: 390, height: 844 })
    assert.equal(await page.locator('#game').getAttribute('data-view'), 'down')
    await click('view')
    assert.equal(await page.locator('#game').getAttribute('data-view'), 'up')
    assert.equal(await page.locator('#view-label').innerText(), '向上')
    assert.equal(await page.locator('#view svg[aria-hidden="true"]').count(), 1)
    if (engine === chromium) await click('view')
    await click('help')
    assert.equal(await mode(), 'help')
    await click('continue')
    await click('audio')
    await click('start')
    assert.equal(await mode(), 'garage')
    const garageStep = () => page.locator('[data-garage-step]:visible').getAttribute('data-garage-step')
    const nextGarage = () => click('garage-next')
    assert.equal(await garageStep(), 'mode')
    assert.equal(await page.locator('.garage-car:visible').count(), 0)
    await click('garage-start') // A hidden start action must not bypass setup.
    assert.equal(await mode(), 'garage')
    await shot('garage-mode')
    await nextGarage()
    assert.equal(await garageStep(), 'course')
    assert.equal(await page.locator('[aria-current="step"]').getAttribute('data-garage-indicator'), 'course')
    assert.equal(await page.locator('#garage-mode-duel:visible').count(), 0)
    await shot('garage-course')
    await nextGarage()
    assert.equal(await garageStep(), 'drivers')
    assert.equal(await page.locator('[aria-current="step"]').getAttribute('data-garage-indicator'), 'drivers')
    assert.equal(await page.locator('.garage-car').count(), 16)
    assert.equal(await page.locator('.garage-car:visible').count(), 16)
    await shot('garage')
    await click('garage-start')
    assert.equal(await page.locator('#game').getAttribute('data-vehicle'), 'ae86')
    await page.locator('#driver-hud').waitFor({ state: 'visible' })
    assert.equal(await page.locator('#driver-player').getAttribute('data-state'), 'neutral')
    const playerBox = await page.locator('#driver-player').boundingBox()
    const rivalBox = await page.locator('#driver-rival').boundingBox()
    assert.ok(playerBox.x < 130 && rivalBox.x > 235, 'single-race portraits sit on opposite sides')
    await page.locator('#driver-player img[src$="racing/ae86-neutral.png?v=6"]').waitFor({ state: 'visible' })
    await page.locator('#driver-rival img[src$="racing/fd3s-neutral.png?v=5"]').waitFor({ state: 'visible' })
    assert.match(await page.locator('#driver-player [data-driver-name]').innerText(), /藤原拓海/)
    assert.match(await page.locator('#driver-rival [data-driver-name]').innerText(), /高桥启介/)
    await shot('grid')
    for (const [width, height] of [[320, 568], [390, 844], [518, 800], [740, 360], [1280, 900]]) {
      await page.setViewportSize({ width, height })
      const { mapBottom, player, opponent, controlTop, hud } = await page.evaluate(() => {
        const canvas = document.querySelector('#world')
        const box = canvas.getBoundingClientRect()
        const bounds = (selector) => {
          const { x, width, height, top, bottom } = document.querySelector(selector).getBoundingClientRect()
          return { x, right: x + width, width, height, top, bottom }
        }
        return {
          // scenery.routeMap centers at 21.3%. Its route plus stroke can extend 35 logical px.
          mapBottom: box.top + box.height * (0.213 + 35 / canvas.height),
          player: bounds('#driver-player'),
          opponent: bounds('#driver-rival'),
          hud: bounds('#driver-hud'),
          controlTop: Math.min(...['#steering', '#nitro', '#drift'].map((s) => bounds(s).top)),
        }
      })
      assert.ok(opponent.top - mapBottom >= 5, `minimap is clear at ${width}×${height}`)
      assert.ok(Math.abs(player.top - opponent.top) < 1, 'duel portraits start at the same height')
      const leftInset = player.x - hud.x, rightInset = hud.right - opponent.right
      assert.ok(leftInset >= 7 && leftInset <= (height > width ? 23 : width * .065), 'player is close to the left safe edge')
      assert.ok(Math.abs(leftInset - rightInset) < 1, 'duel portraits use equal outward margins')
      assert.ok(player.width <= 129 && Math.abs(player.width - opponent.width) < 1, 'portraits are smaller and matched')
      assert.ok(Math.max(player.bottom, opponent.bottom) <= controlTop - 2,
        `duel portraits clear all controls at ${width}×${height}`)
      if (height >= 800 && width < height) {
        assert.ok(player.top / height >= 0.64 && player.bottom / height <= 0.8,
          'on full-height portrait phones the cutouts are down by the controls, not by the minimap')
      }
      await shot(`duel-${width}x${height}`)
      // The future standings rack may intercept touch scrolling, but only
      // within its own clipped bounds; it must not cover any race control.
      const rail = await page.evaluate(() => {
        const host = document.querySelector('#driver-hud')
        const solo = document.querySelector('#driver-rival')
        const list = document.querySelector('#driver-standings')
        host.dataset.opponents = '11'
        solo.hidden = true
        list.hidden = false
        list.dataset.size = 'dense'
        for (let rank = 1; rank <= 12; rank++) {
          const row = document.createElement('div')
          row.className = 'driver-card driver-card--standing'
          row.textContent = '#' + rank
          list.appendChild(row)
        }
        const { top, bottom } = list.getBoundingClientRect()
        const result = { top, bottom, scrollable: list.scrollHeight > list.clientHeight }
        list.hidden = true
        list.replaceChildren()
        solo.hidden = false
        host.dataset.opponents = '1'
        return result
      })
      assert.ok(rail.top - mapBottom >= 5, `standings clear minimap at ${width}×${height}`)
      assert.ok(rail.bottom <= controlTop - 2 && rail.scrollable,
        `standings remain scrollable above controls at ${width}×${height}`)
    }
    await page.setViewportSize({ width: 390, height: 844 })
    await page.evaluate(() => {
      for (let i = 0; i < 40; i++) window.step()
    })
    await click('pause')
    assert.equal(await mode(), 'paused')
    const frozen = await page.locator('#timer').innerText()
    await page.evaluate(() => window.step(20000))
    assert.equal(await page.locator('#timer').innerText(), frozen)
    await click('continue')
    await page.evaluate(() => {
      window.step()
      window.dispatchEvent(new Event('pagehide'))
      window.dispatchEvent(new Event('pageshow'))
    })
    assert.equal(await mode(), 'paused')
    await click('continue')
    async function drive(to, control = true) {
      return page.evaluate(
        ({ to, control }) => {
          const el = (id) => document.getElementById(id)
          const key = (code, pressed) =>
            window.dispatchEvent(new KeyboardEvent(pressed ? 'keydown' : 'keyup', { code }))
          for (let i = 0; i < to && el('game').dataset.mode !== 'finish'; i++) {
            window.step()
            if (el('gap').textContent.includes('对手漂移')) window.sawRivalDrift = true
            window.playerExpressions = window.playerExpressions || new Set()
            window.playerExpressions.add(el('driver-player').dataset.state)
            window.rivalExpressions = window.rivalExpressions || new Set()
            window.rivalExpressions.add(el('driver-rival').dataset.state)
            if (!control) continue
            const pressed = !el('call').hidden && el('call').classList.contains('now')
            const dir = pressed ? (el('call').dataset.dir === 'left' ? 'ArrowLeft' : 'ArrowRight') : ''
            if (dir !== window.driftSteer) {
              if (window.driftSteer) key(window.driftSteer, false)
              key('Space', false)
              if (dir) {
                key(dir, true)
                key('Space', true)
              }
              window.driftSteer = dir
            }
            if (!pressed && el('nitro').classList.contains('full')) {
              key('KeyX', true)
              key('KeyX', false)
            }
          }
          return el('timer').textContent
        },
        { to, control },
      )
    }
    await drive(31)
    const turnLabel = await page.locator('#turn').innerText()
    assert.doesNotMatch(turnLabel, /[\p{Extended_Pictographic}\u2190-\u21ff\u25a0-\u27ff]/u)
    await shot('racing')
    await drive(12)
    await shot('boost')
    await drive(26)
    await shot('nitro')
    await drive(8)
    await shot('fork')
    await drive(297)
    await shot('tunnel')
    await drive(264)
    await shot('bend')
    await drive(480)
    assert.equal(await mode(), 'finish')
    const win = await page.locator('#report').innerText()
    assert.match(win, /18 \/ 18/)
    assert.ok(await page.evaluate(() => window.sawRivalDrift), 'rival drift indicator appears in a real race')
    assert.ok(await page.evaluate(() => window.playerExpressions.has('drift') && window.playerExpressions.has('cheer')))
    assert.ok(
      await page.evaluate(() => ['neutral', 'drift', 'cheer'].every((state) => window.rivalExpressions.has(state))),
      'the 1v1 rival reacts to real drifts and turbo pads as well as returning to neutral',
    )
    assert.ok(!await page.evaluate(() => window.rivalExpressions.has('shock')), 'do not invent rival impacts')
    assert.equal(await page.locator('#result-driver-player').getAttribute('data-state'), 'cheer')
    assert.equal(await page.locator('#result-driver-rival').getAttribute('data-state'), 'shock')
    await page.locator('#result-driver-player img[src$="-cheer.png?v=6"]').waitFor({ state: 'visible' })
    await page.locator('#result-driver-rival img[src$="racing/fd3s-shock.png?v=5"]').waitFor({ state: 'visible' })
    assert.match(win, /^S/)
    if (engine === webkit) assert.ok(await page.evaluate(() => window.stored > 85))
    await shot('win')
    await click('continue')
    await drive(1190, false)
    assert.equal(await mode(), 'finish')
    assert.match(await page.locator('#report').innerText(), /^C/)
    assert.ok(await page.evaluate(() => window.playerExpressions.has('shock')), 'a real race impact shows shock')
    assert.equal(await page.locator('#result-driver-player').getAttribute('data-state'), 'shock')
    assert.equal(await page.locator('#result-driver-rival').getAttribute('data-state'), 'cheer')
    await page.locator('#result-driver-player img[src$="-shock.png?v=6"]').waitFor({ state: 'visible' })
    await page.locator('#result-driver-rival img[src$="racing/fd3s-cheer.png?v=5"]').waitFor({ state: 'visible' })
    await click('change-car')
    assert.equal(await mode(), 'garage')
    await nextGarage()
    await nextGarage()
    await page.locator('.garage-car[data-vehicle="s13"]').click()
    await click('garage-slot-rival')
    await page.locator('.garage-car[data-vehicle="evo3"]').click()
    await click('garage-back')
    assert.equal(await garageStep(), 'course')
    await nextGarage()
    assert.equal(await page.locator('#garage-slot-rival').getAttribute('data-vehicle'), 'evo3')
    await click('garage-back')
    await click('garage-back')
    await click('garage-back')
    assert.equal(await mode(), 'finish')
    await click('change-car')
    await nextGarage()
    await page.locator('#garage-course-list [data-course="akagi"]').click()
    assert.equal(await page.locator('#garage-course-list [data-course="akagi"]').getAttribute('aria-pressed'), 'true')
    await nextGarage()
    assert.equal(await page.locator('.garage-car[aria-pressed="true"]').getAttribute('data-vehicle'), 'ae86')
    assert.equal(await page.locator('#garage-slot-rival').getAttribute('data-vehicle'), 'fd3s')
    await click('garage-slot-rival')
    await page.locator('.garage-car[data-vehicle="gc8"]').click()
    await click('garage-start')
    assert.equal(await mode(), 'count')
    assert.equal(await page.locator('#game').getAttribute('data-vehicle'), 'ae86')
    assert.equal(await page.locator('#game').getAttribute('data-rival-vehicle'), 'gc8')
    assert.equal(await page.locator('#game').getAttribute('data-course'), 'akagi')
    await page.locator('#driver-rival img[src$="racing/gc8-neutral.png?v=5"]').waitFor({ state: 'visible' })
    assert.match(await page.locator('#driver-rival [data-driver-name]').innerText(), /藤原文太/)
    await shot('selected-rival')
    assert.match(await page.locator('#stage').innerText(), /高原林道.*\/14/)
    await drive(185, false)
    await shot('akagi-lakeside')
    await drive(1190, false)
    assert.equal(await mode(), 'finish')
    assert.match(await page.locator('#report').innerText(), /AE86 vs GC8/)
    assert.match(await page.locator('#report').innerText(), /赤城山纪录/)
    await page.locator('#result-driver-rival img[src$="racing/gc8-cheer.png?v=5"]').waitFor({ state: 'visible' })
    await click('continue')
    assert.equal(await mode(), 'count')
    assert.equal(await page.locator('#game').getAttribute('data-rival-vehicle'), 'gc8')
    assert.equal(await page.locator('#game').getAttribute('data-course'), 'akagi')
    await click('pause')
    await click('back')
    assert.equal(await mode(), 'home')
    await click('start')
    await click('garage-mode-group')
    await nextGarage()
    await page.locator('#garage-course-list [data-course="myogi"]').click()
    await nextGarage()
    assert.ok(await page.locator('#garage-slot-rival').isHidden(), 'group race draws opponents, no picker')
    assert.equal(await page.locator('.garage-car:visible').count(), 16)
    async function withDraw(button, draw) {
      await page.evaluate(({ button, draw }) => {
        const orig = Math.random
        try {
          Math.random = () => draw
          document.getElementById(button).click()
        } finally { Math.random = orig }
      }, { button, draw })
    }
    await withDraw('garage-start', 0)
    assert.equal(await mode(), 'count')
    assert.equal(await page.locator('#game').getAttribute('data-course'), 'myogi')
    assert.match(await page.locator('#stage').innerText(), /山门枫道.*\/17/)
    const getField = async () => (await page.locator('#game').getAttribute('data-rival-vehicles')).split(',')
    const firstField = await getField()
    assert.equal(new Set(firstField).size, 3)
    assert.ok(!firstField.includes('ae86'))
    const board = page.locator('#driver-standings')
    assert.ok(await page.locator('#driver-rival').isHidden())
    assert.ok(await board.isVisible())
    assert.deepEqual(await board.locator('[data-rank]').evaluateAll(rows => rows.map(row => row.dataset.rank)), ['1','2','3','4'])
    assert.equal(await board.locator('[data-player=true]').count(), 1)
    await page.waitForFunction(() =>
      document.querySelectorAll('#driver-standings [data-player=false] img:not([hidden])').length === 3)
    assert.equal(await board.locator('[data-player=false][data-state="neutral"]').count(), 3)
    assert.equal(await page.locator('.progress i').count(), 3)
    await shot('group-grid')
    const gridOrder = await board.locator('[data-driver-key]').evaluateAll(rows => rows.map(row => row.dataset.driverKey))
    for (const [width, height] of [[320, 568], [740, 360], [568, 320]]) {
      await page.setViewportSize({ width, height })
      const rails = await board.evaluate(el => ({ visible: el.clientHeight, contents: el.scrollHeight }))
      assert.ok(rails.visible >= rails.contents - 1, 'all four standings are visible at ' + width + '×' + height)
    }
    await page.setViewportSize({ width: 390, height: 844 })
    await drive(100, false)
    assert.match(await page.locator('#gap').innerText(), /第 [1-4]\/4/)
    assert.notDeepEqual(
      await board.locator('[data-driver-key]').evaluateAll(rows => rows.map(row => row.dataset.driverKey)), gridOrder,
    )
    assert.equal(await board.locator('[data-player=false][data-state="neutral"]').count(), 3)
    await shot('group-running')
    await drive(1150, false)
    assert.equal(await mode(), 'finish')
    assert.match(await page.locator('#report').innerText(), /#1[\s\S]*#2[\s\S]*#3[\s\S]*#4/)
    assert.match(await page.locator('#report').innerText(), /妙义山纪录/)
    assert.ok(await page.locator('#result-driver-rival').isHidden(), 'no fictitious single rival in group results')
    await shot('group-result')
    await withDraw('continue', 0.9999)
    assert.equal(await mode(), 'count')
    assert.equal(await page.locator('#game').getAttribute('data-course'), 'myogi')
    const secondField = await getField()
    assert.equal(new Set(secondField).size, 3)
    assert.notDeepEqual(secondField, firstField)
    await click('pause')
    await click('back')
    assert.equal(await mode(), 'home')
    await page.setViewportSize({ width: 320, height: 568 })
    await page.evaluate(() => window.step())
    await shot('small')
    assert.deepEqual(errors, [])
    console.log(name, browser.version(), 'offline, pause/resume, win/loss, restart OK', win)
  } finally {
    await browser.close()
  }
}
