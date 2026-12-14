const stateLabels = { neutral: '专注', drift: '漂移中', cheer: '振奋', shock: '惊讶' }
const expressions = ['neutral', 'drift', 'cheer', 'shock']
const recent = (event, time, seconds) =>
  !!event && Number.isFinite(event.time) && time >= event.time && time - event.time <= seconds
const modelId = (vehicle) => vehicle && /^[a-z0-9]+$/i.test(vehicle.id) ? vehicle.id : ''
const versionByDriver = { ae86: 6, levin: 6, ek9: 6, evo4: 6, sxe10: 6 }
const portraitPath = (id, state) => './art/drivers/racing/' + id + '-' + state + '.png?v=' +
  (versionByDriver[id] || 5)
const fallbackPath = (id) => './art/drivers/' + id + '.png' + (versionByDriver[id] ? '?v=' + versionByDriver[id] : '')

function card(el) {
  return {
    el,
    image: el.querySelector('img'),
    name: el.querySelector('[data-driver-name]'),
    role: el.querySelector('[data-driver-role]'),
    driver: '',
    model: '',
    state: 'neutral',
    displayed: '',
  }
}

function rankCard() {
  const el = document.createElement('div')
  el.className = 'driver-card driver-card--standing'
  el.setAttribute('role', 'listitem')
  el.innerHTML = '<div class="driver-frame"><img alt="" decoding="async" hidden></div>' +
    '<div class="driver-caption"><span data-driver-role></span><b data-driver-name></b></div>'
  return card(el)
}

export class DriverHUD {
  constructor() {
    this.race = document.getElementById('driver-hud')
    this.finish = document.getElementById('driver-results')
    this.rail = document.getElementById('driver-standings')
    this.player = card(document.getElementById('driver-player'))
    this.rival = card(document.getElementById('driver-rival'))
    this.resultPlayer = card(document.getElementById('result-driver-player'))
    this.resultRival = card(document.getElementById('result-driver-rival'))
    this.cards = [this.player, this.rival, this.resultPlayer, this.resultRival]
    this.standings = new Map()
    this.images = new Map()
    this.mode = ''
    this.rail.addEventListener('keydown', (event) => {
      if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '].includes(event.key)) {
        event.stopPropagation()
      }
    })
    this.baseRival = null
    for (const entry of this.cards) this.listen(entry)
  }

  listen(entry) {
    entry.image.addEventListener('error', () => {
      const url = entry.image.getAttribute('src')
      if (!url || url !== entry.displayed) return
      const image = this.images.get(url)
      if (image) image.status = 'missing'
      for (const other of this.allCards()) {
        if (other.displayed !== url) continue
        this.clear(other)
        this.draw(other)
      }
    })
  }

  allCards() {
    return this.cards.concat(Array.from(this.standings.values()))
  }

  setDrivers(playerVehicle, rivalVehicle) {
    this.baseRival = rivalVehicle
    this.assign(this.player, playerVehicle, '你')
    this.assign(this.resultPlayer, playerVehicle, '你')
    this.assign(this.resultRival, rivalVehicle, '对手')
    this.resultRival.el.hidden = !rivalVehicle
    this.setStandings([])
    for (const vehicle of [playerVehicle, rivalVehicle]) {
      const driver = modelId(vehicle)
      if (driver) for (const state of expressions) this.load(portraitPath(driver, state))
    }
  }

  assign(entry, vehicle, role) {
    const model = modelId(vehicle)
    if (entry.model !== model) this.clear(entry)
    entry.model = model
    entry.driver = (vehicle && (vehicle.driver || vehicle.name)) || '未命名车手'
    if (entry.name.textContent !== entry.driver) entry.name.textContent = entry.driver
    if (entry.role.textContent !== role) entry.role.textContent = role
    this.state(entry, 'neutral', true)
  }

  // Rank changes re-order existing cards; group opponents use neutral portraits.
  setStandings(standings) {
    const seen = new Set()
    const rows = (Array.isArray(standings) ? standings : [])
      .filter((row) => {
        if (!row || row.key == null || !modelId(row.vehicle) || seen.has(String(row.key))) return false
        seen.add(String(row.key))
        return true
      })
      .map((row, index) => ({
        key: String(row.key),
        rank: Number.isFinite(Number(row.rank)) && row.rank > 0 ? Number(row.rank) : null,
        player: row.player === true,
        vehicle: row.vehicle,
        index,
      }))
      .sort((a, b) => (a.rank || Infinity) - (b.rank || Infinity) || a.index - b.index)
    const opponents = rows.filter((row) => !row.player)
    const multi = opponents.length > 1
    this.race.dataset.opponents = String(rows.length ? opponents.length : Number(!!this.baseRival))
    this.rail.hidden = !multi
    this.rival.el.hidden = multi || (rows.length > 0 && opponents.length === 0) ||
      (!rows.length && !this.baseRival)
    if (!multi) {
      this.rail.textContent = ''
      this.standings.clear()
      const lone = opponents[0]
      delete this.rival.el.dataset.rank
      delete this.rival.el.dataset.driverKey
      if (lone) {
        this.rival.el.dataset.driverKey = lone.key
        if (lone.rank !== null) this.rival.el.dataset.rank = String(lone.rank)
      }
      this.assign(this.rival, lone ? lone.vehicle : this.baseRival,
        lone && lone.rank !== null ? '#' + lone.rank + ' 对手' : '对手')
      return
    }

    // Reuse nodes so repeated rankings do not reload or flash their images.
    this.rail.dataset.size = rows.length > 5 ? 'dense' : 'compact'
    const keys = new Set(rows.map((row) => row.key))
    for (const [key, entry] of this.standings) {
      if (keys.has(key)) continue
      entry.el.remove()
      this.standings.delete(key)
    }
    rows.forEach((row, index) => {
      let entry = this.standings.get(row.key)
      if (!entry) {
        entry = rankCard()
        this.listen(entry)
        this.standings.set(row.key, entry)
      }
      entry.el.dataset.driverKey = row.key
      entry.el.dataset.player = String(row.player)
      entry.el.dataset.rank = row.rank === null ? '' : String(row.rank)
      this.assign(entry, row.vehicle, (row.rank === null ? '' : '#' + row.rank + ' ') +
        (row.player ? '你' : '对手'))
      const position = this.rail.children[index]
      if (position !== entry.el) this.rail.insertBefore(entry.el, position || null)
    })
  }

  setMode(mode) {
    if (mode === this.mode) return
    this.mode = mode
    this.race.hidden = mode !== 'playing' && mode !== 'count'
    this.finish.hidden = mode !== 'finish'
  }

  update(race, mode) {
    if (typeof mode === 'string') this.setMode(mode)
    if (this.mode === 'count') {
      this.state(this.player, 'neutral')
      this.state(this.rival, 'neutral')
      return
    }
    if (!race || this.mode !== 'playing') return
    const time = race.time
    const goodGrade = race.last && (race.last.grade === 'PERFECT' || race.last.grade === 'GREAT')
    const happy = race.nitro > 0 || recent(race.lastDrift, time, 0.72) ||
      (goodGrade && recent(race.last, time, 1.1))
    this.state(this.player, race.impact > 0.14 ? 'shock' : happy ? 'cheer' :
      race.drifting ? 'drift' : 'neutral')
    // Only the expanded 1v1 rival reacts. The standings list is deliberately static.
    if (!this.rival.el.hidden) {
      const bot = race.bot
      this.state(this.rival, bot && bot.drifting ? 'drift' :
        bot && bot.pad > 0 ? 'cheer' : 'neutral')
    }
  }

  results(win, place = 0) {
    this.resultPlayer.role.textContent = place ? '你 · 第 ' + place + ' 名' : win ? '你 · 获胜' : '你 · 落败'
    this.resultRival.role.textContent = win ? '对手 · 落败' : '对手 · 获胜'
    this.resultRival.el.hidden = !!place
    this.state(this.resultPlayer, win ? 'cheer' : 'shock')
    this.state(this.resultRival, place || this.rival.el.hidden ? 'neutral' : win ? 'shock' : 'cheer')
  }

  state(entry, state, force = false) {
    if (entry.state === state && !force) return
    entry.state = state
    entry.el.dataset.state = state
    entry.el.title = entry.driver + ' · ' + stateLabels[state]
    this.draw(entry)
  }

  load(path) {
    if (this.images.has(path)) return this.images.get(path)
    const image = new Image()
    const record = { status: 'pending', image }
    this.images.set(path, record)
    const done = (status) => {
      record.status = status
      for (const entry of this.allCards()) {
        if (entry.model && (path === portraitPath(entry.model, entry.state) ||
          path === portraitPath(entry.model, 'neutral') ||
          path === fallbackPath(entry.model))) this.draw(entry)
      }
    }
    image.onload = () => done('ready')
    image.onerror = () => done('missing')
    image.src = path
    return record
  }

  clear(entry) {
    entry.displayed = ''
    entry.image.hidden = true
    entry.image.removeAttribute('src')
    delete entry.el.dataset.asset
  }

  draw(entry) {
    if (!entry.model) return
    const neutral = portraitPath(entry.model, 'neutral')
    const desired = portraitPath(entry.model, entry.state)
    const desiredImage = this.load(desired)
    const neutralImage = this.load(neutral)
    let next = desiredImage.status === 'ready' ? desired :
      neutralImage.status === 'ready' ? neutral : ''
    let usingFallback = false
    // Wait for neutral racing art before loading the garage crop; this avoids
    // flashing the wrong composition while the transparent art is loading.
    if (!next && neutralImage.status === 'missing') {
      const fallback = fallbackPath(entry.model)
      if (this.load(fallback).status === 'ready') {
        next = fallback
        usingFallback = true
      }
    }
    if (!next) {
      if (entry.displayed && !this.images.get(entry.displayed)) this.clear(entry)
      return
    }
    if (next === entry.displayed) return
    entry.displayed = next
    entry.el.dataset.asset = usingFallback ? 'fallback' : 'racing'
    entry.image.setAttribute('src', next)
    entry.image.hidden = false
  }
}
