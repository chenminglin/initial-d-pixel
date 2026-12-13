const stateLabels = { neutral: '专注', drift: '漂移中', cheer: '振奋', shock: '惊讶' }
const expressions = ['neutral', 'drift', 'cheer', 'shock']
const recent = (event, time, seconds) =>
  !!event && Number.isFinite(event.time) && time >= event.time && time - event.time <= seconds

function portraitPath(id, state) {
  return state === 'neutral'
    ? './art/drivers/' + id + '.png'
    : './art/drivers/expressions/' + id + '-' + state + '.png'
}

function card(id) {
  const el = document.getElementById(id)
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

export class DriverHUD {
  constructor() {
    this.race = document.getElementById('driver-hud')
    this.finish = document.getElementById('driver-results')
    this.cards = [
      card('driver-player'),
      card('driver-rival'),
      card('result-driver-player'),
      card('result-driver-rival'),
    ]
    this.images = new Map()
    this.mode = ''
    for (const entry of this.cards) {
      entry.image.addEventListener('error', () => {
        const url = entry.image.getAttribute('src')
        if (!url || url !== entry.displayed) return
        const image = this.images.get(url)
        if (image) image.status = 'missing'
        const affected = this.cards.filter((other) => other.displayed === url)
        for (const other of affected) {
          this.clear(other)
          this.draw(other)
        }
      })
    }
  }

  setDrivers(playerVehicle, rivalVehicle) {
    const vehicles = [playerVehicle, rivalVehicle]
    this.cards.forEach((entry, n) => {
      const vehicle = vehicles[n % 2]
      const model = vehicle && /^[a-z0-9]+$/i.test(vehicle.id) ? vehicle.id : ''
      if (entry.model !== model) this.clear(entry)
      entry.model = model
      entry.driver = (vehicle && (vehicle.driver || vehicle.name)) || '未命名车手'
      if (entry.name.textContent !== entry.driver) entry.name.textContent = entry.driver
      entry.role.textContent = n % 2 ? '对手' : '你'
      this.state(entry, 'neutral', true)
    })
    for (const vehicle of vehicles) {
      if (!vehicle || !/^[a-z0-9]+$/i.test(vehicle.id)) continue
      for (const state of expressions) this.load(portraitPath(vehicle.id, state))
    }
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
      this.state(this.cards[0], 'neutral')
      this.state(this.cards[1], 'neutral')
      return
    }
    if (!race || this.mode !== 'playing') return
    const time = race.time
    const goodGrade = race.last && (race.last.grade === 'PERFECT' || race.last.grade === 'GREAT')
    const happy = race.nitro > 0 || recent(race.lastDrift, time, 0.72) ||
      (goodGrade && recent(race.last, time, 1.1))
    this.state(this.cards[0], race.impact > 0.14 ? 'shock' : happy ? 'cheer' :
      race.drifting ? 'drift' : 'neutral')
    const bot = race.bot
    this.state(this.cards[1], bot && bot.drifting ? 'drift' : bot && bot.pad > 0 ? 'cheer' : 'neutral')
  }

  results(win) {
    this.cards[2].role.textContent = win ? '你 · 获胜' : '你 · 落败'
    this.cards[3].role.textContent = win ? '对手 · 落败' : '对手 · 获胜'
    this.state(this.cards[2], win ? 'cheer' : 'shock')
    this.state(this.cards[3], win ? 'shock' : 'cheer')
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
      // The current expression may have changed while this image was in flight.
      for (const entry of this.cards) {
        if (entry.model && (path === portraitPath(entry.model, entry.state) ||
          path === portraitPath(entry.model, 'neutral'))) this.draw(entry)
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
  }

  draw(entry) {
    if (!entry.model) return
    const neutral = portraitPath(entry.model, 'neutral')
    const desired = portraitPath(entry.model, entry.state)
    const desiredImage = this.load(desired)
    const neutralImage = this.load(neutral)
    // While an asset is loading or when an optional state is absent, use the
    // neutral portrait without ever flashing a missing-image icon.
    const next = desiredImage.status === 'ready' ? desired :
      neutralImage.status === 'ready' ? neutral : ''
    if (!next) {
      if (entry.displayed) this.clear(entry)
      return
    }
    if (next === entry.displayed) return
    entry.displayed = next
    entry.image.setAttribute('src', next)
    entry.image.hidden = false
  }
}
