import { rivalVehicleFor } from './vehicles.js'
import { canPickVehicle, unlockCondition, vehicleUnlocked } from './vehicle-unlocks.js'

const byId = (id) => document.getElementById(id)
const revisedPortraits = new Set(['levin', 'ek9', 'evo4', 'sxe10'])
const portraitPath = (id) => './art/drivers/' + id + '.png' + (revisedPortraits.has(id) ? '?v=7' : '')
const svgNS = 'http://www.w3.org/2000/svg'

function courseIcon(course) {
  const width = 152, height = 64, padding = 7
  const points = []
  // A rigid 90° rotation makes the long mountain descent legible on the card.
  // No mirroring or independent X/Y scaling, so the corner shapes stay intact.
  function sample(s) {
    const { x, y } = course.road(s)
    points.push([-y, x])
  }
  for (let s = 0; s < course.finish; s += 10) sample(s)
  sample(course.finish)
  const xs = points.map(([x]) => x), ys = points.map(([, y]) => y)
  const left = Math.min(...xs), right = Math.max(...xs)
  const top = Math.min(...ys), bottom = Math.max(...ys)
  const scale = Math.min((width - 2 * padding) / (right - left || 1), (height - 2 * padding) / (bottom - top || 1))
  const coords = points.map(([x, y]) => [
    Math.round((width / 2 + (x - (left + right) / 2) * scale) * 10) / 10,
    Math.round((height / 2 + (y - (top + bottom) / 2) * scale) * 10) / 10,
  ])
  const svg = document.createElementNS(svgNS, 'svg')
  svg.classList.add('garage-course-outline')
  svg.setAttribute('viewBox', '0 0 ' + width + ' ' + height)
  svg.setAttribute('aria-hidden', 'true')
  const add = (tag, attrs) => {
    const element = document.createElementNS(svgNS, tag)
    for (const [key, value] of Object.entries(attrs)) element.setAttribute(key, String(value))
    svg.appendChild(element)
  }
  const path = coords.map(([x, y], i) => (i ? 'L' : 'M') + x + ' ' + y).join('')
  add('path', { class: 'course-edge', d: path })
  add('path', { class: 'course-line', d: path })
  const [startX, startY] = coords[0], [endX, endY] = coords[coords.length - 1]
  add('circle', { class: 'course-start', cx: startX, cy: startY, r: 3.3 })
  add('rect', { class: 'course-end', x: endX - 3, y: endY - 3, width: 6, height: 6, rx: 1 })
  return svg
}

export class Garage {
  constructor({ vehicles, initialId, initialRivalId, courses = [], initialCourseId, preview, onSelect, onStart, onBack,
    workshop, getTune, equipmentShop, getProgress = () => undefined }) {
    this.vehicles = vehicles
    this.preview = preview
    this.onSelect = onSelect
    this.onStart = onStart
    this.onBack = onBack
    this.workshop = workshop
    this.getTune = getTune
    this.getProgress = getProgress
    this.equipmentShop = equipmentShop
    this.shopButton = byId('garage-shop')
    this.shopButton?.addEventListener('click', () => this.openShop())
    this.root = byId('garage')
    this.roster = byId('garage-roster')
    this.panels = [...this.root.querySelectorAll('[data-garage-step]')]
    this.indicators = [...this.root.querySelectorAll('[data-garage-indicator]')]
    this.next = byId('garage-next')
    this.courses = courses
    this.courseList = byId('garage-course-list')
    this.courseList.textContent = ''
    byId('garage-courses').hidden = !courses.length
    this.courseButtons = courses.map(course => {
      const button = document.createElement('button')
      button.type = 'button'
      button.dataset.course = course.id
      const label = document.createElement('strong')
      label.textContent = course.name
      const detail = document.createElement('small')
      const turns = Array.isArray(course.bends) ? course.bends.length : course.bends
      detail.textContent = (course.finish / 1000).toFixed(2) + ' km · ' + turns + '弯'
      button.append(courseIcon(course), label, detail)
      button.addEventListener('click', () => this.selectCourse(course.id))
      this.courseList.appendChild(button)
      return button
    })
    this.modes = { duel: byId('garage-mode-duel'), group: byId('garage-mode-group') }
    for (const [mode, button] of Object.entries(this.modes)) {
      button.addEventListener('click', () => {
        if (!this.match || this.mode === mode) return
        this.setMatch(this.match.player, this.match.rival ?? this.duelRival, mode)
      })
    }
    this.difficulty = 'normal'
    this.difficultyButtons = [...this.root.querySelectorAll('[data-difficulty]')]
    for (const button of this.difficultyButtons) {
      button.addEventListener('click', () => this.selectDifficulty(button.dataset.difficulty))
    }
    this.slots = { player: byId('garage-slot-player'), rival: byId('garage-slot-rival') }
    for (const [side, slot] of Object.entries(this.slots)) {
      slot.addEventListener('click', () => {
        if (this.mode === 'group') return
        this.active = side
        this.renderMatch()
      })
    }
    this.confirm = byId('garage-start')
    this.tuneButton = byId('garage-tune')
    this.back = byId('garage-back')
    this.portrait = byId('garage-portrait')
    // One live portrait, one car canvas. Place them together instead of
    // duplicating either image in the metadata panel or the model strip.
    this.stage = this.root.querySelector('.garage-showcase .garage-stage')
    const cutIn = document.createElement('div')
    cutIn.className = 'garage-cut-in'
    cutIn.appendChild(this.portrait)
    this.stage.appendChild(cutIn)
    this.code = document.createElement('span')
    this.code.className = 'garage-hero-code'
    this.stage.appendChild(this.code)
    this.driverPlate = document.createElement('span')
    this.driverPlate.className = 'garage-driver-plate'
    this.stage.appendChild(this.driverPlate)
    this.stage.querySelector('.garage-stage-top > span').textContent = '车库'
    byId('garage-duel-tip').textContent = '左右滑动选车，点我方或对手切换席位。'
    byId('garage-group-tip').textContent = '选好自己的车，其他三位车手随机出战。'
    this.context = byId('garage-preview').getContext('2d')
    this.context.imageSmoothingEnabled = false
    this.reducedMotion = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false }
    this.selection = -1
    this.frame = 0
    this.lastDraw = 0
    this.facing = -0.65
    this.animate = this.animate.bind(this)
    this.fields = {}
    for (const name of ['team', 'name', 'driver', 'drive', 'desc']) {
      this.fields[name] = byId('garage-' + name)
    }
    this.stats = [...this.root.querySelectorAll('[data-garage-stat]')]
    this.roster.textContent = ''
    this.buttons = vehicles.map(vehicle => {
      const button = document.createElement('button')
      button.type = 'button'
      button.className = 'garage-car'
      button.dataset.vehicle = vehicle.id
      button.style.setProperty('--car-accent', vehicle.accent || '#ffcb2b')
      button.setAttribute('aria-pressed', 'false')
      button.tabIndex = -1
      const top = document.createElement('span')
      top.className = 'garage-car-top'
      top.setAttribute('aria-hidden', 'true')
      const label = document.createElement('strong')
      label.textContent = vehicle.shortName || vehicle.id.toUpperCase()
      const sub = document.createElement('small')
      sub.textContent = vehicle.driver || vehicle.name
      const portrait = document.createElement('img')
      portrait.className = 'garage-car-portrait'
      portrait.alt = ''
      portrait.draggable = false
      portrait.width = portrait.height = 128
      portrait.decoding = 'async'
      portrait.src = portraitPath(vehicle.id)
      top.append(portrait)
      const role = document.createElement('span')
      role.className = 'garage-car-role'
      role.hidden = true
      const requirement = document.createElement('span')
      requirement.className = 'garage-car-condition'
      requirement.hidden = true
      button.append(top, label, sub, role, requirement)
      button.addEventListener('click', () => this.select(vehicle.id, true))
      this.roster.appendChild(button)
      return button
    })
    this.confirm.addEventListener('click', () => {
      if (this.root.hidden || this.step !== 'drivers' || !this.match || this.confirm.disabled) return
      this.onStart(this.match.player, this.match.rival, this.mode, this.courseId, this.difficulty)
    })
    this.next.addEventListener('click', () => {
      if (this.root.hidden || (this.step !== 'mode' && this.step !== 'course')) return
      this.showStep(this.step === 'mode' && this.courses.length ? 'course' : 'drivers')
    })
    this.tuneButton?.addEventListener('click', () => this.openTune())
    this.back.addEventListener('click', () => this.previous())
    this.root.addEventListener('keydown', (event) => this.keydown(event))
    this.setMatch(initialId, initialRivalId, 'duel', initialCourseId)
  }
  selectDifficulty(id) {
    const choice = this.difficultyButtons.find(button => button.dataset.difficulty === id)
    if (!choice) return
    this.difficulty = id
    for (const button of this.difficultyButtons) {
      button.setAttribute('aria-pressed', String(button === choice))
    }
    byId('garage-difficulty-info').textContent = choice.dataset.detail
  }
  selectCourse(id) {
    const course = this.courses.find(c => c.id === id) || this.courses[0]
    if (!course) return
    this.courseId = course.id
    byId('garage-course-info').textContent = course.description
    for (const button of this.courseButtons) {
      button.setAttribute('aria-pressed', String(button.dataset.course === course.id))
    }
  }
  setMatch(playerId, rivalId, mode = 'duel', courseId = this.courseId) {
    this.selectCourse(courseId)
    this.mode = mode === 'group' ? 'group' : 'duel'
    const group = this.mode === 'group'
    this.root.dataset.mode = this.mode
    this.modes.duel.setAttribute('aria-pressed', String(!group))
    this.modes.group.setAttribute('aria-pressed', String(group))
    this.slots.rival.hidden = group
    this.slots.player.disabled = group
    byId('garage-random').hidden = !group
    byId('garage-duel-tip').hidden = group
    byId('garage-group-tip').hidden = !group
    const progress = this.getProgress()
    const player = this.vehicles.find(v => v.id === playerId && vehicleUnlocked(v.id, progress))
      || this.vehicles.find(v => vehicleUnlocked(v.id, progress)) || this.vehicles[0]
    const others = this.vehicles.filter(v => v !== player)
    const rival = others.find(v => v.id === rivalId) ||
      others.find(v => v.id === rivalVehicleFor(player.id).id) || others[0]
    // Remember the duel choice independently: driving that car in a group isn't a swap.
    this.duelRival = group ? rivalId : rival?.id
    this.match = rival ? { player: player.id, rival: group ? null : rival.id } : null
    this.confirm.disabled = !this.match || (group && others.length < 3)
    this.active = 'player'
    if (this.match) this.renderMatch()
  }
  open() {
    if (!this.root.hidden) return
    this.root.hidden = false
    this.showStep('mode')
  }
  previous() {
    if (this.root.hidden) return
    if (this.step === 'shop') {
      this.showStep(this.shopFrom || 'mode')
      this.shopButton?.focus({ preventScroll: true })
    } else if (this.step === 'tuning') this.returnFromTune()
    else if (this.step === 'mode') this.onBack()
    else this.showStep(this.step === 'drivers' && this.courses.length ? 'course' : 'mode')
  }
  showStep(step) {
    this.stopPreview()
    this.step = step
    this.root.dataset.step = step
    for (const panel of this.panels) {
      panel.hidden = panel.dataset.garageStep !== step
      if (!panel.hidden) panel.scrollTop = 0
    }
    for (const indicator of this.indicators) {
      if (indicator.dataset.garageIndicator === (step === 'tuning' ? 'drivers' : step)) indicator.setAttribute('aria-current', 'step')
      else indicator.removeAttribute('aria-current')
    }
    const drivers = step === 'drivers'
    this.next.hidden = drivers || step === 'tuning' || step === 'shop'
    if (this.shopButton) this.shopButton.hidden = !this.equipmentShop || (step !== 'mode' && !drivers)
    this.confirm.hidden = !drivers
    this.back.setAttribute('aria-label', step === 'mode' ? '返回' : '返回上一步')
    this.root.scrollTop = 0
    const target = step === 'shop' ? byId('shop-appearance') : step === 'tuning' ? this.back : step === 'mode' ? this.modes[this.mode]
      : step === 'course' ? this.courseButtons.find(button => button.dataset.course === this.courseId)
      : this.buttons[this.selection]
    const focus = target || this.back
    focus.focus({ preventScroll: true })
    if (!drivers) return
    this.revealSelection()
    this.facing = -0.65
    this.lastDraw = 0
    this.draw()
    if (!this.reducedMotion.matches) this.frame = requestAnimationFrame(this.animate)
  }
  openShop() {
    if (this.root.hidden || !this.equipmentShop || (this.step !== 'mode' && this.step !== 'drivers')) return
    this.shopFrom = this.step
    this.equipmentShop.open()
    this.showStep('shop')
  }
  openTune() {
    if (this.root.hidden || this.step !== 'drivers' || !this.workshop || !this.match) return
    const car = this.vehicles.find(vehicle => vehicle.id === this.match.player)
    if (!car) return
    this.showStep('tuning')
    this.workshop.open(car, this.getTune(car.id))
  }
  returnFromTune() {
    if (this.step !== 'tuning') return
    this.workshop?.close()
    this.showStep('drivers')
    this.tuneButton?.focus({ preventScroll: true })
  }
  stopPreview() {
    if (this.frame) cancelAnimationFrame(this.frame)
    this.frame = 0
  }
  close() {
    if (this.step === 'tuning') this.workshop?.close()
    this.root.hidden = true
    this.stopPreview()
  }
  select(id, focus = false, notify = true) {
    if (!this.match || !this.vehicles.some(v => v.id === id) ||
      !canPickVehicle(id, this.active, this.match, this.getProgress())) return false
    const previous = this.match[this.active]
    if (id !== previous) {
      const other = this.active === 'player' ? 'rival' : 'player'
      if (this.mode === 'duel' && this.match[other] === id) this.match[other] = previous
      this.match[this.active] = id
      this.renderMatch()
      if (notify) this.onSelect(this.match.player, this.match.rival, this.mode)
    } else this.revealSelection()
    if (focus) this.buttons[this.selection].focus({ preventScroll: true })
    return true
  }
  // Only move the strip. Scrolling the document or a parent panel here
  // would push the vehicle poster off screen on short phones.
  revealSelection() {
    const button = this.buttons[this.selection]
    if (!button || !this.roster.clientWidth) return
    const card = button.getBoundingClientRect()
    const left = this.roster.getBoundingClientRect().left + this.roster.clientLeft
    const right = left + this.roster.clientWidth
    if (card.left < left) this.roster.scrollLeft -= Math.ceil(left - card.left) + 4
    else if (card.right > right) this.roster.scrollLeft += Math.ceil(card.right - right) + 4
  }
  renderMatch() {
    if (!this.match) return
    for (const [side, slot] of Object.entries(this.slots)) {
      slot.setAttribute('aria-pressed', String(side === this.active))
      if (slot.hidden) {
        delete slot.dataset.vehicle
        continue
      }
      const car = this.vehicles.find(v => v.id === this.match[side])
      slot.dataset.vehicle = car.id
      slot.querySelector('b').textContent = car.shortName
      slot.querySelector('strong').textContent = car.driver
    }
    const id = this.match[this.active]
    const index = this.vehicles.findIndex(v => v.id === id)
    this.roster.setAttribute('aria-label', this.active === 'player' ? '选择我方车辆' : '选择对手车辆')
    this.selection = index
    const vehicle = this.vehicles[index]
    this.root.dataset.pick = this.active
    this.code.textContent = vehicle.shortName
    this.driverPlate.textContent = vehicle.driver
    this.portrait.src = portraitPath(id)
    // Alternate a CSS keyframe only on an actual change. No forced layout,
    // timers or new per-frame work; reduced-motion uses the same still art.
    if (this.stage.dataset.vehicle !== id) {
      this.stage.dataset.vehicle = id
      this.stage.dataset.swap = this.stage.dataset.swap === 'a' ? 'b' : 'a'
    }
    this.root.style.setProperty('--garage-accent', vehicle.accent || '#ffcb2b')
    for (const name of ['team', 'name', 'driver', 'drive', 'desc']) {
      this.fields[name].textContent = vehicle[name] || ''
    }
    for (const stat of this.stats) {
      const value = Math.min(5, Math.max(0, Number(vehicle.ratings[stat.dataset.garageStat]) || 0))
      stat.style.setProperty('--garage-rating', (value * 20) + '%')
      stat.querySelector('b').textContent = value.toFixed(1)
    }
    const progress = this.getProgress()
    const count = this.vehicles.filter(({ id }) => vehicleUnlocked(id, progress)).length
    byId('garage-unlock-info').textContent = this.active === 'player'
      ? '已解锁 ' + count + ' / ' + this.vehicles.length + ' 辆 · 达成条件自动解锁'
      : '对手可用全部车辆（不能和我方是同一辆）'
    this.buttons.forEach((button, n) => {
      const carId = this.vehicles[n].id
      const locked = this.active === 'player' && !vehicleUnlocked(carId, progress)
      const requirement = button.querySelector('.garage-car-condition')
      button.disabled = !canPickVehicle(carId, this.active, this.match, progress)
      button.dataset.locked = String(locked)
      requirement.hidden = !locked
      requirement.textContent = locked ? unlockCondition(carId) : ''
      if (locked) button.title = '未解锁：' + requirement.textContent
      else if (button.disabled) button.title = '不能和我方选同一辆车'
      else button.removeAttribute('title')
      const seat = carId === this.match.player ? 'player' : carId === this.match.rival ? 'rival' : ''
      if (seat) button.dataset.slot = seat
      else delete button.dataset.slot
      const role = button.querySelector('.garage-car-role')
      role.hidden = !seat
      role.textContent = seat === 'player' ? '我方' : seat === 'rival' ? '对手' : ''
      button.setAttribute('aria-pressed', n === index ? 'true' : 'false')
      button.tabIndex = n === index ? 0 : -1
    })
    this.facing = -0.65
    if (!this.root.hidden && this.step === 'drivers') {
      this.revealSelection()
      this.draw()
    }
  }
  animate(time) {
    this.frame = 0
    if (this.root.hidden || this.step !== 'drivers' || this.reducedMotion.matches) return
    if (time - this.lastDraw >= 66) {
      this.facing += 0.034
      this.lastDraw = time
      this.draw()
    }
    this.frame = requestAnimationFrame(this.animate)
  }
  draw() {
    const vehicle = this.vehicles[this.selection]
    if (!vehicle) return
    const sprite = this.preview(vehicle.id, this.facing, vehicle.id === this.match.player)
    this.context.clearRect(0, 0, 96, 96)
    if (sprite) this.context.drawImage(sprite, 0, 0, 96, 96)
  }
  keydown(event) {
    if (this.root.hidden || event.altKey || event.ctrlKey || event.metaKey) return
    const key = event.key
    if (key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      if (!event.repeat) this.previous()
    } else if ((this.step === 'tuning' || this.step === 'shop') && key !== 'Tab') {
      // Let native part selectors keep their keyboard behavior.
      event.stopPropagation()
    } else if (this.step === 'drivers' && this.roster.contains(event.target) &&
      (key === 'ArrowUp' || key === 'ArrowDown')) {
      // Columns are consecutive pairs. Keep left/right cycling through every
      // eligible car, even when one entire row is locked.
      event.preventDefault()
      event.stopPropagation()
      const row = key === 'ArrowUp' ? 0 : 1
      const target = this.buttons[2 * Math.floor(this.selection / 2) + row]
      if (target && !target.disabled && target !== this.buttons[this.selection]) target.click()
    } else if (key === 'ArrowLeft' || key === 'ArrowRight' || key === 'Home' || key === 'End') {
      event.preventDefault()
      event.stopPropagation()
      const cards = this.step === 'mode'
        ? (event.target.closest('#garage-difficulty') ? this.difficultyButtons : Object.values(this.modes))
        : this.step === 'course' ? this.courseButtons : this.buttons.filter(button => !button.disabled)
      if (!cards.length) return
      const current = cards.findIndex(card => card.getAttribute('aria-pressed') === 'true')
      const next = key === 'Home' ? 0 : key === 'End' ? cards.length - 1 :
        (current + (key === 'ArrowLeft' ? -1 : 1) + cards.length) % cards.length
      // Driver clicks focus the chosen card themselves, without scrolling its ancestors.
      if (this.step !== 'drivers') cards[next].focus()
      cards[next].click()
    } else if (key === 'Enter' || key === ' ') {
      // Confirm from the roster; preserve native activation for the footer and back.
      event.stopPropagation()
      if (event.repeat) event.preventDefault()
      else if (key === 'Enter' && this.step === 'drivers' && this.roster.contains(event.target)) {
        event.preventDefault()
        this.confirm.click()
      }
    } else if (key === 'Tab') {
      const visible = [...this.root.querySelectorAll('button:enabled')].filter(button =>
        button.tabIndex >= 0 && button.getClientRects().length > 0)
      const first = visible[0]
      const last = visible[visible.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }
  }
}
