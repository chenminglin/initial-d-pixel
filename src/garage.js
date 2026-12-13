const byId = (id) => document.getElementById(id)
const pad = (n) => (n < 10 ? '0' : '') + n
const PAGE_SIZE = 6

export class Garage {
  constructor({ vehicles, initialId, preview, onSelect, onStart, onBack }) {
    this.vehicles = vehicles
    this.preview = preview
    this.onSelect = onSelect
    this.onStart = onStart
    this.onBack = onBack
    this.root = byId('garage')
    this.roster = byId('garage-roster')
    this.confirm = byId('garage-start')
    this.back = byId('garage-back')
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
      const number = document.createElement('span')
      number.textContent = pad(index + 1)
      number.setAttribute('aria-hidden', 'true')
      const label = document.createElement('strong')
      label.textContent = vehicle.shortName || vehicle.id.toUpperCase()
      const sub = document.createElement('small')
      sub.textContent = vehicle.driver || vehicle.name
      button.append(number, label, sub)
      button.addEventListener('click', () => this.select(vehicle.id, true))
      this.roster.appendChild(button)
      return button
    })
    this.pages = byId('garage-pages')
    const pageCount = Math.ceil(vehicles.length / PAGE_SIZE)
    this.pages.hidden = pageCount < 2
    this.pageButtons = Array.from({ length: pageCount }, (_, page) => {
      const button = document.createElement('button')
      button.type = 'button'
      button.className = 'garage-page'
      button.setAttribute('aria-controls', 'garage-roster')
      const first = page * PAGE_SIZE
      const end = Math.min(first + PAGE_SIZE, vehicles.length)
      button.textContent = page === 0 ? '经典阵容' : page === 1 ? '新增车型' : '第 ' + (page + 1) + ' 组'
      const range = document.createElement('small')
      range.textContent = pad(first + 1) + '–' + pad(end)
      button.appendChild(range)
      button.addEventListener('click', () => {
        // Stay focused on the filter; arrows can still move across all cars.
        if (Math.floor(this.selection / PAGE_SIZE) !== page) this.select(vehicles[first].id)
      })
      this.pages.appendChild(button)
      return button
    })
    this.confirm.addEventListener('click', () => {
      const vehicle = this.vehicles[this.selection]
      if (vehicle && !this.root.hidden) this.onStart(vehicle.id)
    })
    this.back.addEventListener('click', () => this.onBack())
    this.root.addEventListener('keydown', (event) => this.keydown(event))
    const initial = vehicles.find((vehicle) => vehicle.id === initialId) || vehicles[0]
    if (initial) this.select(initial.id, false, false)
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
    const index = this.vehicles.findIndex((vehicle) => vehicle.id === id)
    if (index < 0) return false
    if (index === this.selection) {
      if (focus) this.buttons[index].focus()
      return true
    }
    this.selection = index
    const vehicle = this.vehicles[index]
    const page = Math.floor(index / PAGE_SIZE)
    this.pageButtons.forEach((button, i) => button.setAttribute('aria-pressed', i === page ? 'true' : 'false'))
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
      button.hidden = Math.floor(n / PAGE_SIZE) !== page
      button.setAttribute('aria-pressed', n === index ? 'true' : 'false')
      button.tabIndex = n === index ? 0 : -1
    })
    this.facing = -0.65
    if (!this.root.hidden) this.draw()
    if (focus) this.buttons[index].focus()
    if (notify) this.onSelect(id)
    return true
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
      const first = this.back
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
