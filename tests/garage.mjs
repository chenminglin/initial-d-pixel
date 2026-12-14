import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { pathToFileURL } from 'node:url'

const launchOptions = process.env.CHROMIUM_BIN ? { executablePath: process.env.CHROMIUM_BIN } : {}
const browser = await chromium.launch(launchOptions)
const url = pathToFileURL('dist-minitool/index.html').href
const ids = ['ae86', 'fc3s', 'fd3s', 'r32', 's13', 'eg6', 'sileighty', 'evo3', 'sw20', 'ap1', 'gc8', 'ea11r', 'levin', 'ek9', 'evo4', 'sxe10']
// Full-roster visual regression runs with an established campaign save.
const unlockedGarage = async page => page.addInitScript(() => {
  window.xhs = {
    launchOptions: { miniToolEnv: { buildVersion: '9460000' } },
    miniTool: {
      getStorage: async ({ key }) => ({
        data: key === 'akina.tunes.v1' ? JSON.stringify({ version: 1, progress: { finishes: 10 } }) : '',
      }),
      setStorage: async () => ({ errMsg: 'setStorage:ok' }),
    },
  }
})
async function checkCardInStrip(page, selector = '[aria-pressed="true"]') {
  const visible = await page.locator('#garage-roster').evaluate((strip, selector) => {
    const area = strip.getBoundingClientRect()
    const card = strip.querySelector(selector).getBoundingClientRect()
    return card.left >= area.left - 1 && card.right <= area.right + 1
  }, selector)
  assert.ok(visible, 'the requested driver card must be fully inside the horizontal strip')
}

async function checkDriverSwipe(page) {
  const strip = page.locator('#garage-roster')
  const preview = page.locator('#garage-preview')
  const before = await preview.boundingBox()
  const box = await strip.boundingBox()
  const initial = await strip.evaluate(el => ({
    selected: el.querySelector('[aria-pressed="true"]').dataset.vehicle,
    horizontal: el.scrollWidth > el.clientWidth,
    overflow: el.scrollHeight - el.clientHeight,
  }))
  assert.ok(initial.horizontal && initial.overflow <= 1, 'horizontal rail without vertical scrolling')
  const footer = await page.locator('.garage-footer').boundingBox()
  assert.ok(box.y >= 0 && box.y + box.height <= footer.y + 1, 'both rows clear the action bar')
  assert.ok(before.y >= 0 && before.y + before.height <= page.viewportSize().height + 1)
  const session = await page.context().newCDPSession(page)
  const move = (type, fraction) => session.send('Input.dispatchTouchEvent', {
    type, touchPoints: fraction == null ? [] : [{ x: box.x + box.width * fraction, y: box.y + box.height * .75 }],
  })
  await move('touchStart', .85)
  for (const fraction of [.72, .6, .45, .3, .15]) await move('touchMove', fraction)
  await move('touchEnd')
  await session.detach()
  await page.waitForFunction(() => document.getElementById('garage-roster').scrollLeft > 20)
  // Reach the far edge without locator.tap auto-scrolling its ancestors.
  await strip.evaluate(el => { el.scrollLeft = el.scrollWidth })
  await checkCardInStrip(page, '[data-vehicle="sxe10"]')
  assert.equal(await strip.locator('[aria-pressed="true"]').getAttribute('data-vehicle'), initial.selected)
  const after = await preview.boundingBox()
  assert.ok(Math.abs(after.y - before.y) < 1 && Math.abs(after.x - before.x) < 1, 'swiping must not move the preview')
}

async function checkTwoRows(page) {
  const geometry = await page.locator('#garage-roster').evaluate(rail => {
    const cards = [...rail.children]
    const roles = cards.filter(card => card.dataset.slot).map(card => {
      const portrait = card.querySelector('.garage-car-portrait').getBoundingClientRect()
      const tag = card.querySelector('.garage-car-role')
      const box = tag.getBoundingClientRect()
      return { role: card.dataset.slot, text: tag.textContent, outsidePortrait: box.left >= portrait.right }
    })
    return {
      roles,
      rows: new Set(cards.map(card => card.offsetTop)).size,
      columns: new Set(cards.map(card => card.offsetLeft)).size,
      paired: cards.every((card, i) => i % 2 === 0 || (card.offsetLeft === cards[i-1].offsetLeft &&
        card.offsetTop >= cards[i-1].offsetTop + cards[i-1].offsetHeight)),
      overflow: rail.scrollHeight - rail.clientHeight,
      conditionsFit: cards.every(card => {
        const condition = card.querySelector('.garage-car-condition')
        return condition.hidden || (condition.getBoundingClientRect().bottom <= card.getBoundingClientRect().bottom &&
          condition.scrollWidth <= condition.clientWidth + 1)
      }),
    }
  })
  assert.ok(geometry.roles.some(r => r.role === 'player' && r.text === '我方'))
  assert.ok(geometry.roles.some(r => r.role === 'rival' && r.text === '对手'))
  assert.ok(geometry.roles.every(r => r.outsidePortrait), 'seat labels never overlap the portrait')
  assert.equal(geometry.rows, 2)
  assert.equal(geometry.columns, ids.length / 2)
  assert.ok(geometry.paired && geometry.overflow <= 1 && geometry.conditionsFit)
  assert.equal(await page.locator('.garage-car-top > span, #garage-index').count(), 0)
}

async function checkSelectionPoster(page, minFace, minThumb) {
  await checkTwoRows(page)
  const poster = await page.locator('.garage-showcase').evaluate(root => {
    const box = selector => {
      const r = root.querySelector(selector).getBoundingClientRect()
      return { x: r.x, y: r.y, width: r.width, height: r.height, right: r.right, bottom: r.bottom }
    }
    return { face: box('#garage-portrait'), stage: box('.garage-stage'), car: box('#garage-preview'),
      plate: box('.garage-driver-plate'), detail: box('.garage-detail') }
  })
  const {face,stage,car,plate,detail} = poster
  assert.ok(face.width >= minFace && face.height >= minFace,
    'full-height driver art must be visibly larger than the old avatar')
  assert.ok(Math.abs(face.x - stage.x) < 1 && Math.abs(face.height - stage.height) < 1,
    'the cut-in fills the left edge of the stage')
  assert.ok(car.width > stage.width * .5 && car.x + car.width / 2 > face.right,
    'rotating car takes the right side of the poster')
  assert.ok(plate.y > face.y && plate.bottom <= stage.bottom, 'driver nameplate stays inside the scene')
  assert.ok(detail.y >= stage.bottom - 1 || detail.x >= stage.right - 1, 'stats never cover the artwork')
  const thumbs = await page.locator('.garage-car-portrait').evaluateAll(images =>
    images.map(img => {
      const r = img.getBoundingClientRect(), card = img.closest('button').getBoundingClientRect()
      return { size: Math.min(r.width, r.height), inside: r.left >= card.left && r.right <= card.right + 1 }
    }))
  assert.equal(thumbs.length, ids.length)
  assert.ok(thumbs.every(t => t.size >= minThumb && t.inside), 'all roster portraits are legible and contained')
}

try {
  const fresh = await browser.newPage({ reducedMotion: 'reduce', offline: true })
  await fresh.goto(url)
  await fresh.locator('#start').click()
  await fresh.locator('#garage-next').click()
  await fresh.locator('#garage-next').click()
  assert.deepEqual(await fresh.locator('.garage-car:enabled').evaluateAll(list => list.map(el => el.dataset.vehicle)), ['ae86', 'fc3s', 'fd3s', 's13'])
  await checkTwoRows(fresh)
  assert.equal(await fresh.locator('.garage-car[data-locked="true"]').count(), ids.length - 4)
  assert.match(await fresh.locator('.garage-car[data-vehicle="eg6"]').innerText(), /首次完赛/)
  assert.match(await fresh.locator('#garage-unlock-info').innerText(), /4 \/ 16 辆/)
  const newcomers = ['秋山涉', '舘智幸', '岩城清次', '秋山延彦']
  assert.deepEqual(await fresh.locator('.garage-car small').allTextContents().then(names => names.slice(-4)), newcomers)
  for (const id of ids.slice(-4)) {
    const card = fresh.locator('.garage-car[data-vehicle="' + id + '"]')
    assert.ok(await card.isDisabled())
    assert.ok((await card.locator('.garage-car-condition:visible').innerText()).trim())
  }
  await fresh.locator('#garage-slot-rival').click()
  assert.ok(await fresh.locator('.garage-car[data-vehicle="sxe10"]').isEnabled())
  await fresh.locator('.garage-car[data-vehicle="sxe10"]').click()
  assert.ok(await fresh.locator('.garage-car[data-vehicle="ae86"]').isDisabled())
  await fresh.close()

  const page = await browser.newPage({ viewport: { width: 1280, height: 760 }, offline: true, reducedMotion: 'reduce' })
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('request', (request) => {
    if (!request.url().startsWith('file:') && !request.url().startsWith('data:')) errors.push(request.url())
  })
  const mode = () => page.locator('#game').getAttribute('data-mode')
  const selected = () => page.locator('.garage-car[aria-pressed="true"]').getAttribute('data-vehicle')
  await unlockedGarage(page)
  await page.goto(url)
  await page.locator('#start:enabled').waitFor()
  await page.keyboard.press('Space')
  assert.equal(await mode(), 'garage')
  assert.equal(await page.getByRole('dialog', { name: '车库' }).count(), 1)
  assert.doesNotMatch(await page.locator('.garage-header').innerText(), /选择对战阵容/)
  const step = () => page.locator('[data-garage-step]:visible').getAttribute('data-garage-step')
  assert.equal(await step(), 'mode')
  await page.locator('#garage-next').focus()
  await page.keyboard.press('Enter')
  assert.equal(await step(), 'course')
  const coursePaths = await page.locator('#garage-course-list .course-line').evaluateAll(lines =>
    lines.map(line => ({ data: line.getAttribute('d'), length: line.getTotalLength() })))
  assert.equal(coursePaths.length, 3)
  assert.equal(new Set(coursePaths.map(({ data }) => data)).size, 3)
  assert.ok(coursePaths.every(({ data, length }) => data.startsWith('M') && length > 120))
  assert.equal(await page.locator('#garage-course-list .course-start').count(), 3)
  assert.equal(await page.locator('#garage-course-list .course-end').count(), 3)
  await page.locator('#garage-next').focus()
  await page.keyboard.press('Enter')
  assert.equal(await step(), 'drivers')
  await checkSelectionPoster(page, 190, 50)
  assert.equal(await selected(), 'ae86')
  assert.equal(await page.locator('.garage-car:visible').count(), ids.length)
  assert.equal(await page.locator('.garage-page').count(), 0)
  await page.waitForFunction(count => {
    const thumbs = [...document.querySelectorAll('.garage-car-portrait')]
    return thumbs.length === count && thumbs.every((img) => img.complete && img.naturalWidth === 128)
  }, ids.length)
  assert.equal(new Set(await page.locator('.garage-car-portrait').evaluateAll((images) => images.map(({ src }) => src))).size, ids.length)
  assert.equal(await page.locator('.garage-car[aria-pressed="true"]:focus').count(), 1)
  await page.keyboard.press('ArrowDown')
  assert.equal(await selected(), 'fc3s')
  await page.keyboard.press('ArrowUp')
  assert.equal(await selected(), 'ae86')
  const fingerprints = new Set()
  const ratings = new Set()
  for (const id of ids) {
    assert.equal(await selected(), id)
    await checkCardInStrip(page)
    assert.equal(await page.locator('#garage-portrait').getAttribute('src'), './art/drivers/' + id + '.png' + (ids.slice(-4).includes(id) ? '?v=7' : ''))
    await page.waitForFunction(() => {
      const image = document.querySelector('#garage-portrait')
      return image.complete && image.naturalWidth === 128
    })
    assert.equal(await page.locator('.garage-car[aria-pressed="true"]:visible').count(), 1)
    assert.equal(await page.locator('.garage-car:visible').count(), ids.length)
    const png = await page.locator('#garage-preview').evaluate((c) => {
      const pixels = c.getContext('2d').getImageData(0, 0, c.width, c.height).data
      if (!pixels.some((v, i) => i % 4 === 3 && v > 0)) throw Error('Blank vehicle sprite')
      return c.toDataURL()
    })
    fingerprints.add(png)
    ratings.add((await page.locator('[data-garage-stat] b').allTextContents()).join(','))
    await page.keyboard.press('ArrowRight')
  }
  assert.equal(fingerprints.size, ids.length)
  assert.equal(ratings.size, ids.length)
  assert.equal(await selected(), 'ae86')
  await page.keyboard.press('End')
  assert.equal(await selected(), 'sxe10')
  await checkCardInStrip(page)
  await page.keyboard.press('Home')
  assert.equal(await selected(), 'ae86')
  await checkCardInStrip(page)
  await page.keyboard.press('ArrowLeft')
  assert.equal(await selected(), 'sxe10')
  await checkCardInStrip(page)
  await page.keyboard.press('Escape')
  assert.equal(await step(), 'course')
  await page.keyboard.press('Escape')
  assert.equal(await step(), 'mode')
  await page.keyboard.press('Escape')
  assert.equal(await mode(), 'home')
  assert.equal(await page.evaluate(() => document.activeElement.id), 'start')
  await page.keyboard.press('Space')
  await page.locator('#garage-next').click()
  await page.locator('#garage-next').click()
  assert.equal(await selected(), 'ae86')
  await page.keyboard.press('ArrowRight')
  assert.equal(await selected(), 'fc3s')
  await page.locator('#garage-slot-rival').focus()
  await page.keyboard.press('Enter')
  await page.keyboard.press('End')
  assert.equal(await selected(), 'sxe10')
  await page.keyboard.press('Enter')
  assert.equal(await mode(), 'count')
  assert.equal(await page.locator('#game').getAttribute('data-vehicle'), 'fc3s')
  assert.equal(await page.locator('#game').getAttribute('data-rival-vehicle'), 'sxe10')
  assert.deepEqual(errors, [])
  await page.close()

  for (const viewport of [{ width: 390, height: 844 }, { width: 390, height: 740 }, { width: 320, height: 568 }, { width: 740, height: 360 }]) {
    const mobile = await browser.newPage({ viewport, isMobile: true, hasTouch: true, offline: true, reducedMotion: 'reduce' })
    const failures = []
    mobile.on('pageerror', (error) => failures.push(error.message))
    await unlockedGarage(mobile)
    await mobile.goto(url)
    await mobile.locator('#start:enabled').tap()
    assert.doesNotMatch(await mobile.locator('.garage-header').innerText(), /选择对战阵容/)
    await mobile.locator('#garage-next').tap()
    if (viewport.width === 390) await mobile.screenshot({ path: 'checks/garage-course-outlines.png' })
    await mobile.locator('#garage-next').tap()
    await checkDriverSwipe(mobile)
    await checkSelectionPoster(mobile, viewport.width === 390 ? 138 : 112, viewport.width === 390 ? 46 : 40)
    await mobile.locator('.garage-car[data-vehicle="sxe10"]').tap()
    assert.equal(await mobile.locator('.garage-car[aria-pressed="true"]').getAttribute('data-vehicle'), 'sxe10')
    assert.equal(await mobile.locator('.garage-car:visible').count(), ids.length)
    assert.equal(await mobile.locator('#garage-portrait').getAttribute('src'), './art/drivers/sxe10.png?v=7')
    await mobile.locator('#garage-slot-rival').tap()
    await checkCardInStrip(mobile)
    await mobile.locator('.garage-car[data-vehicle="sxe10"]').tap()
    assert.equal(await mobile.locator('#garage-slot-player').getAttribute('data-vehicle'), 'fd3s')
    assert.equal(await mobile.locator('#garage-slot-rival').getAttribute('data-vehicle'), 'sxe10')
    await mobile.locator('.garage-car[data-vehicle="fd3s"]').tap()
    assert.equal(await mobile.locator('#garage-slot-player').getAttribute('data-vehicle'), 'sxe10')
    await mobile.locator('.garage-car[data-vehicle="ek9"]').tap()
    assert.equal(await mobile.locator('.garage-car:visible').count(), ids.length)
    assert.equal(await mobile.locator('#garage-slot-rival').getAttribute('data-vehicle'), 'ek9')
    if (viewport.width === 390) await mobile.screenshot({ path: 'checks/garage-expanded-phone.png', fullPage: true })
    await mobile.locator('#garage-start').tap()
    await mobile.locator('#game[data-mode="count"][data-vehicle="sxe10"][data-rival-vehicle="ek9"]').waitFor()
    assert.deepEqual(failures, [])
    await mobile.close()
  }
  console.log('Garage: sixteen distinct previews and ratings, keyboard and phone in one list, cancel and confirm, offline')
} finally {
  await browser.close()
}
