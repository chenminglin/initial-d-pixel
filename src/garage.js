import { rivalVehicleFor } from './vehicles.js'

const byId = (id) => document.getElementById(id)
const pad = (n) => (n < 10 ? '0' : '') + n
const portraitPath = (id) => './art/drivers/' + id + '.png'

export class Garage {
  constructor({ vehicles, initialId, initialRivalId, courses = [], initialCourseId, preview, onSelect, onStart, onBack }) {
    this.vehicles = vehicles
    this.preview = preview
    this.onSelect = onSelect
    this.onStart = onStart
    this.onBack = onBack
    this.root = byId('garage')
    this.roster = byId('garage-roster')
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
      button.append(label, detail)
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
    this.slots = { player: byId('garage-slot-player'), rival: byId('garage-slot-rival') }
    for (const [side, slot] of Object.entries(this.slots)) {
      slot.addEventListener('click', () => {
        if (this.mode === 'group') return
        this.active = side
        this.renderMatch()
      })
    }
    this.confirm = byId('garage-start')
    this.back = byId('garage-back')
    this.portrait = byId('garage-portrait')
    this.context = byId('garage-preview').getContext('2d')
    this.context.imageSmoothingEnabled = false
    this.reducedMotion = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false }
    this.selection = -1
    this.frame = 0
    this.lastDraw = 0
    this.facing = -0.65
    this.animate = this.animate.bind(this)
    this.fields = {}
    for (const name of ['index', 'team', 'name', 'driver', 'drive', 'desc']) {
      this.fields[name] = byId('garage-' + name)
    }
    this.stats = [...this.root.querySelectorAll('[data-garage-stat]')]
    this.roster.textContent = ''
    this.buttons = vehicles.map((vehicle, index) => {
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
      const number = document.createElement('span')
      number.textContent = pad(index + 1)
      number.setAttribute('aria-hidden', 'true')
      const label = document.createElement('strong')
      label.textContent = vehicle.shortName || vehicle.id.toUpperCase()
      const sub = document.createElement('small')
      sub.textContent = vehicle.driver || vehicle.name
      const portrait = document.createElement('img')
      portrait.className = 'garage-car-portrait'
      portrait.alt = ''
      portrait.width = portrait.height = 128
      portrait.decoding = 'async'
      portrait.src = portraitPath(vehicle.id)
      top.append(number, portrait)
      button.append(top, label, sub)
      button.addEventListener('click', () => this.select(vehicle.id, true))
      this.roster.appendChild(button)
      return button
    })
    this.confirm.addEventListener('click', () => {
      if (this.match && !this.root.hidden) this.onStart(this.match.player, this.match.rival, this.mode, this.courseId)
    })
    this.back.addEventListener('click', () => this.onBack())
    this.root.addEventListener('keydown', (event) => this.keydown(event))
    this.setMatch(initialId, initialRivalId, 'duel', initialCourseId)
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
    const player = this.vehicles.find(v => v.id === playerId) || this.vehicles[0]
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
    this.root.scrollTop = 0
    if (this.buttons[this.selection]) this.buttons[this.selection].focus({ preventScroll: true })
    this.facing = -0.65
    this.lastDraw = 0
    this.draw()
    if (!this.reducedMotion.matches) this.frame = requestAnimationFrame(this.animate)
  }
  close() {
    this.root.hidden = true
    if (this.frame) cancelAnimationFrame(this.frame)
    this.frame = 0
  }
  select(id, focus = false, notify = true) {
    if (!this.match || !this.vehicles.some(v => v.id === id)) return false
    const previous = this.match[this.active]
    if (id !== previous) {
      const other = this.active === 'player' ? 'rival' : 'player'
      if (this.mode === 'duel' && this.match[other] === id) this.match[other] = previous
      this.match[this.active] = id
      this.renderMatch()
      if (notify) this.onSelect(this.match.player, this.match.rival, this.mode)
    }
    if (focus) this.buttons[this.selection].focus()
    return true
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
    this.portrait.src = portraitPath(id)
    this.root.style.setProperty('--garage-accent', vehicle.accent || '#ffcb2b')
    this.fields.index.textContent = pad(index + 1) + ' / ' + pad(this.vehicles.length)
    for (const name of ['team', 'name', 'driver', 'drive', 'desc']) {
      this.fields[name].textContent = vehicle[name] || ''
    }
    for (const stat of this.stats) {
      const value = Math.min(5, Math.max(0, Number(vehicle.ratings[stat.dataset.garageStat]) || 0))
      stat.style.setProperty('--garage-rating', (value * 20) + '%')
      stat.querySelector('b').textContent = value.toFixed(1)
    }
    this.buttons.forEach((button, n) => {
      const carId = this.vehicles[n].id
      if (carId === this.match.player) button.dataset.slot = 'player'
      else if (carId === this.match.rival) button.dataset.slot = 'rival'
      else delete button.dataset.slot
      button.setAttribute('aria-pressed', n === index ? 'true' : 'false')
      button.tabIndex = n === index ? 0 : -1
    })
    this.facing = -0.65
    if (!this.root.hidden) this.draw()
  }
  animate(time) {
    this.frame = 0
    if (this.root.hidden || this.reducedMotion.matches) return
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
    const sprite = this.preview(vehicle.id, this.facing)
    this.context.clearRect(0, 0, 96, 96)
    if (sprite) this.context.drawImage(sprite, 0, 0, 96, 96)
  }
  keydown(event) {
    if (this.root.hidden || event.altKey || event.ctrlKey || event.metaKey) return
    const key = event.key
    if (key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      this.onBack()
    } else if (key === 'ArrowLeft' || key === 'ArrowRight' || key === 'Home' || key === 'End') {
      event.preventDefault()
      event.stopPropagation()
      if (this.courseList.contains(event.target)) {
        const length = this.courses.length
        const current = this.courseButtons.indexOf(event.target)
        const next = key === 'Home' ? 0 : key === 'End' ? length - 1 :
          (current + (key === 'ArrowLeft' ? -1 : 1) + length) % length
        this.courseButtons[next].focus()
        this.selectCourse(this.courses[next].id)
        return
      }
      const length = this.vehicles.length
      if (!length) return
      const next = key === 'Home' ? 0 : key === 'End' ? length - 1 :
        (this.selection + (key === 'ArrowLeft' ? -1 : 1) + length) % length
      this.select(this.vehicles[next].id, true)
    } else if (key === 'Enter' || key === ' ') {
      // Confirm from the roster; preserve native activation for the footer and back.
      event.stopPropagation()
      if (key === 'Enter' && this.roster.contains(event.target)) {
        event.preventDefault()
        if (!event.repeat) this.confirm.click()
      }
    } else if (key === 'Tab') {
      const first = this.modes.duel
      const last = this.confirm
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
