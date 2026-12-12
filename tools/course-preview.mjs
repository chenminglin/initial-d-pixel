import { chromium } from 'playwright'
const browser = await chromium.launch()
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
  page.on('pageerror', console.error)
  await page.goto('http://127.0.0.1:52731/')
  await page.waitForSelector('#start:enabled')
  await page.click('#start')
  await page.screenshot({ path: 'checks/grid-down.png' })
  await page.click('#view')
  await page.screenshot({ path: 'checks/grid-up.png' })
  await page.click('#pause')
  await page.evaluate(async () => {
    const { World } = await import('/src/world.js')
    const { images } = await import('/src/draw.js')
    const { Race } = await import('/src/race.js')
    const art = await images([
      'sun',
      'snow',
      'sun0',
      'sun1',
      'sun2',
      'sun3',
      'snow0',
      'snow1',
      'snow2',
      'snow3',
    ])
    const world = new World(art)
    document.body.innerHTML =
      '<canvas id="road" width="222" height="460" style="height:100vh;width:100%;image-rendering:pixelated"></canvas>'
    const c = document.querySelector('#road').getContext('2d')
    c.imageSmoothingEnabled = false
    window.preview = (s, view = -1) => {
      const race = new Race()
      race.view = view
      race.time = 10
      race.player.s = s
      race.bot.s = s + 7
      if (s === 1072) race.player.flight = 0.45
      race.player.speed = 46
      world.reset()
      world.draw(c, race)
    }
  })
  for (const s of [68, 122, 546, 577, 1018, 1072, 1160, 2180, 2550, 3290, 3768, 4700]) {
    await page.evaluate((s) => window.preview(s), s)
    await page.screenshot({ path: 'checks/course-' + s + '.png' })
  }
} finally {
  await browser.close()
}
